import type { Prisma } from '../generated/prisma/client.js';
import { enDias, fechaADate, hoyLocal } from '../common/fechas.js';

/**
 * Reglas de inventario por lotes, compartidas por productos, ventas, compras y reportes.
 *
 * - El stock real vive en los lotes. `producto.existencia` es la suma de sus lotes
 *   activos y se actualiza en la MISMA transacción que cambia un lote.
 * - Un lote vencido no se vende. Uno "por vencer" sí, y se ofrece primero.
 */

export type EstadoLote = 'vencido' | 'por_vencer' | 'ok';
export type AlertaProducto = 'agotados' | 'stock_bajo' | 'por_vencer' | 'vencidos';

/** Fechas de referencia para clasificar lotes: hoy y el límite del aviso. */
export function referenciaVencimiento(diasPorVencer: number) {
  return { hoy: fechaADate(hoyLocal()), limite: enDias(diasPorVencer) };
}

export function estadoLote(vencimiento: Date | null, ref: { hoy: Date; limite: Date }): EstadoLote {
  if (!vencimiento) return 'ok';
  if (vencimiento < ref.hoy) return 'vencido';
  if (vencimiento <= ref.limite) return 'por_vencer';
  return 'ok';
}

/** Lotes que cuentan como stock: activos y con unidades. */
export const loteConStock = { activo: true, existencia: { gt: 0 } } satisfies Prisma.LoteWhereInput;

/** Orden de venta: primero el que vence antes; los que no vencen, al final. */
export const ordenLotes = [{ vencimiento: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }] satisfies Prisma.LoteOrderByWithRelationInput[];

/**
 * Filtro de productos por alerta.
 * `stockMinimo` es una referencia a la columna (cada producto tiene su propio mínimo).
 */
export function filtroAlerta(
  alerta: AlertaProducto,
  ref: { hoy: Date; limite: Date },
  stockMinimo: Prisma.IntFieldRefInput<'Producto'>,
): Prisma.ProductoWhereInput {
  switch (alerta) {
    case 'agotados':
      return { existencia: { lte: 0 } };
    case 'stock_bajo':
      return { existencia: { gt: 0, lte: stockMinimo } };
    case 'por_vencer':
      return { lotes: { some: { ...loteConStock, vencimiento: { gte: ref.hoy, lte: ref.limite } } } };
    case 'vencidos':
      return { lotes: { some: { ...loteConStock, vencimiento: { lt: ref.hoy } } } };
  }
}

/** Recalcula `producto.existencia` sumando sus lotes activos. Llamar dentro de la transacción. */
export async function sincronizarExistencia(tx: Prisma.TransactionClient, productoIds: Iterable<number>) {
  for (const productoId of new Set(productoIds)) {
    const suma = await tx.lote.aggregate({ where: { productoId, activo: true }, _sum: { existencia: true } });
    await tx.producto.update({ where: { id: productoId }, data: { existencia: suma._sum.existencia ?? 0 } });
  }
}

/**
 * Si el producto tiene stock en `existencia` pero no hay lotes que lo cubran
 * (stock cargado antes de reactivar lotes), crea un lote "legacy" sin vencimiento.
 */
export async function asegurarCoberturaLotes(tx: Prisma.TransactionClient, productoId: number) {
  const producto = await tx.producto.findUniqueOrThrow({
    where: { id: productoId },
    select: { existencia: true, precioCompraCentavos: true },
  });
  const suma = await tx.lote.aggregate({ where: { productoId, activo: true }, _sum: { existencia: true } });
  const enLotes = suma._sum.existencia ?? 0;
  const faltante = producto.existencia - enLotes;
  if (faltante > 0) {
    await tx.lote.create({
      data: {
        productoId,
        numero: '',
        vencimiento: null,
        cantidadInicial: faltante,
        existencia: faltante,
        costoCentavos: producto.precioCompraCentavos,
      },
    });
  }
}

export type ParteFefo = { loteId: number; unidades: number; costoCentavos: number };

/**
 * Descuenta unidades FEFO (vence primero; sin fecha al final). No vende lotes vencidos.
 * Devuelve las partes tomadas de cada lote para registrarlas en el detalle de venta.
 */
export async function descontarFefo(
  tx: Prisma.TransactionClient,
  productoId: number,
  unidades: number,
  descripcion: string,
): Promise<ParteFefo[]> {
  if (unidades <= 0) return [];
  await asegurarCoberturaLotes(tx, productoId);
  const hoy = fechaADate(hoyLocal());
  const lotes = await tx.lote.findMany({
    where: { productoId, activo: true, existencia: { gt: 0 }, OR: [{ vencimiento: null }, { vencimiento: { gte: hoy } }] },
    orderBy: ordenLotes,
    select: { id: true, existencia: true, costoCentavos: true },
  });
  let restante = unidades;
  const partes: ParteFefo[] = [];
  for (const lote of lotes) {
    if (restante <= 0) break;
    const tomado = Math.min(lote.existencia, restante);
    const { count } = await tx.lote.updateMany({
      where: { id: lote.id, activo: true, existencia: { gte: tomado } },
      data: { existencia: { decrement: tomado } },
    });
    if (count === 0) continue;
    partes.push({ loteId: lote.id, unidades: tomado, costoCentavos: lote.costoCentavos });
    restante -= tomado;
  }
  if (restante > 0) {
    const actual = await tx.producto.findUnique({ where: { id: productoId }, select: { existencia: true } });
    throw Object.assign(new Error(`Stock insuficiente de "${descripcion}": quedan ${actual?.existencia ?? 0} unidades.`), {
      codigo: 'STOCK',
    });
  }
  await sincronizarExistencia(tx, [productoId]);
  return partes;
}

/** "aaaa-mm-dd" o null. */
export function fechaCorta(fecha: Date | null): string | null {
  return fecha ? fecha.toISOString().slice(0, 10) : null;
}
