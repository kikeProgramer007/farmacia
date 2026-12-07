import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { aMonto } from '../common/dinero.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ArqueoQuery } from './caja.schemas.js';

/**
 * Arqueo de caja de un día: cuánto se vendió, cuánto se ganó y cómo se cobró.
 *
 * - Ganancia = solo productos: importe vendido (ya con descuento) − cantidad × costo.
 * - Los servicios se informan aparte; no entran en la ganancia.
 * - Efectivo = lo que debe quedar en caja (el cambio ya está descontado).
 * - Las ventas anuladas no suman; se informan aparte.
 */
@Injectable()
export class CajaService {
  constructor(private readonly prisma: PrismaService) {}

  async arqueo({ fecha, usuarioId }: ArqueoQuery) {
    const rango = { gte: inicioDelDia(fecha), lt: inicioDelDia(fecha, 1) };
    const delDia: Prisma.VentaWhereInput = { activo: true, fecha: rango };
    const filtro: Prisma.VentaWhereInput = { ...delDia, ...(usuarioId ? { usuarioId } : {}) };

    const delDiaGastos: Prisma.GastoWhereInput = { anulado: false, fecha: rango, ...(usuarioId ? { usuarioId } : {}) };
    const [ventas, detalles, anuladas, todasDelDia, compras, gastos, fondos, otrosIngresos] = await Promise.all([
      this.prisma.venta.findMany({
        where: { ...filtro, anulada: false },
        select: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
      }),
      this.prisma.detalleVenta.findMany({
        where: { venta: { ...filtro, anulada: false } },
        select: {
          cantidad: true,
          unidades: true,
          totalCentavos: true,
          descuentoCentavos: true,
          costoCentavos: true,
          servicioId: true,
          loteId: true,
          descripcion: true,
        },
      }),
      this.prisma.venta.aggregate({ where: { ...filtro, anulada: true }, _count: true, _sum: { totalCentavos: true } }),
      // Para el selector y el cuadro "por vendedor" se usan todas las ventas del día.
      this.prisma.venta.findMany({
        where: { ...delDia, anulada: false },
        select: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true, usuario: { select: { id: true, nombre: true } } },
      }),
      this.prisma.compra.aggregate({ where: { anulada: false, fecha: rango }, _count: true, _sum: { totalCentavos: true } }),
      this.prisma.gasto.findMany({ where: delDiaGastos, select: { montoCentavos: true, metodo: true, categoria: { select: { nombre: true } } } }),
      // Fondo de cambio de las cajas abiertas ese día (efectivo que ya estaba en el cajón).
      this.prisma.cajaTurno.aggregate({ where: { abiertaEn: rango, ...(usuarioId ? { usuarioId } : {}) }, _sum: { montoInicialCentavos: true }, _count: true }),
      this.prisma.otroIngreso.groupBy({
        by: ['metodo'],
        where: { anulado: false, fecha: rango, ...(usuarioId ? { usuarioId } : {}) },
        _sum: { montoCentavos: true },
        _count: true,
        orderBy: { metodo: 'asc' },
      }),
    ]);

    let productos = 0, costo = 0, servicios = 0, descuentos = 0, unidades = 0, lineasSinCosto = 0;
    const porServicio = new Map<string, { cantidad: number; total: number }>();
    for (const d of detalles) {
      descuentos += d.descuentoCentavos;
      if (d.servicioId) {
        servicios += d.totalCentavos;
        const s = porServicio.get(d.descripcion) ?? { cantidad: 0, total: 0 };
        s.cantidad += d.cantidad;
        s.total += d.totalCentavos;
        porServicio.set(d.descripcion, s);
      } else {
        productos += d.totalCentavos;
        costo += d.cantidad * d.costoCentavos;
        unidades += d.unidades || d.cantidad;
        if (d.costoCentavos === 0) lineasSinCosto++;
      }
    }

    const total = ventas.reduce((s, v) => s + v.totalCentavos, 0);
    const efectivo = ventas.reduce((s, v) => s + v.pagoEfectivoCentavos, 0);
    const qr = ventas.reduce((s, v) => s + v.pagoQrCentavos, 0);
    const gananciaProductos = productos - costo;
    const gastosTotal = gastos.reduce((s, g) => s + g.montoCentavos, 0);
    const gastoDe = (m: string) => gastos.filter((g) => g.metodo === m).reduce((s, g) => s + g.montoCentavos, 0);
    const gastosEfectivo = gastoDe('efectivo');
    const gastosQr = gastoDe('qr');
    const fondo = fondos._sum.montoInicialCentavos ?? 0;
    const ingresoDe = (m: string) => otrosIngresos.find((x) => x.metodo === m)?._sum.montoCentavos ?? 0;
    const ingresosEfectivo = ingresoDe('efectivo');
    const ingresosQr = ingresoDe('qr');
    const ingresosTotal = ingresosEfectivo + ingresosQr;
    const ingresosCantidad = otrosIngresos.reduce((s, x) => s + x._count, 0);
    const porCategoria = new Map<string, { cantidad: number; total: number }>();
    for (const g of gastos) {
      const c = porCategoria.get(g.categoria.nombre) ?? { cantidad: 0, total: 0 };
      c.cantidad++;
      c.total += g.montoCentavos;
      porCategoria.set(g.categoria.nombre, c);
    }

    const vendedores = new Map<number, { id: number; nombre: string; ventas: number; total: number; efectivo: number; qr: number }>();
    for (const v of todasDelDia) {
      const x = vendedores.get(v.usuario.id) ?? { id: v.usuario.id, nombre: v.usuario.nombre, ventas: 0, total: 0, efectivo: 0, qr: 0 };
      x.ventas++;
      x.total += v.totalCentavos;
      x.efectivo += v.pagoEfectivoCentavos;
      x.qr += v.pagoQrCentavos;
      vendedores.set(v.usuario.id, x);
    }

    return {
      fecha,
      usuarioId: usuarioId ?? null,
      ventas: ventas.length,
      unidades,
      total: aMonto(total),
      productos: aMonto(productos),
      servicios: aMonto(servicios),
      descuentos: aMonto(descuentos),
      efectivo: aMonto(efectivo),
      qr: aMonto(qr),
      costo: aMonto(costo),
      gananciaProductos: aMonto(gananciaProductos),
      // Solo productos; los servicios no suman.
      ganancia: aMonto(gananciaProductos),
      // % de ganancia sobre lo vendido en productos
      margen: productos > 0 ? Math.round((gananciaProductos / productos) * 1000) / 10 : 0,
      // Líneas de productos vendidas de lotes sin costo cargado: su ganancia sale inflada.
      lineasSinCosto,
      anuladas: { cantidad: anuladas._count, total: aMonto(anuladas._sum.totalCentavos ?? 0) },
      compras: { cantidad: compras._count, total: aMonto(compras._sum.totalCentavos ?? 0) },
      // Gastos del día: los de efectivo salieron de la caja.
      gastos: {
        cantidad: gastos.length,
        total: aMonto(gastosTotal),
        efectivo: aMonto(gastosEfectivo),
        otros: aMonto(gastosTotal - gastosEfectivo),
        porCategoria: [...porCategoria.entries()].map(([nombre, c]) => ({ nombre, cantidad: c.cantidad, total: aMonto(c.total) })).sort((a, b) => Number(b.total) - Number(a.total)),
      },
      // Efectivo que debe haber de lo vendido hoy, ya descontados los gastos pagados con efectivo.
      efectivoNeto: aMonto(efectivo - gastosEfectivo),
      // Ganancia de productos después de gastos (servicios no entran).
      gananciaNeta: aMonto(gananciaProductos - gastosTotal),
      // Otros ingresos del día (los de efectivo entraron a la caja).
      otrosIngresos: { cantidad: ingresosCantidad, total: aMonto(ingresosTotal), efectivo: aMonto(ingresosEfectivo) },
      // Efectivo que debe haber en el cajón: fondo + cobrado en efectivo + otros ingresos en efectivo − gastos en efectivo.
      efectivoEnCaja: aMonto(fondo + efectivo + ingresosEfectivo - gastosEfectivo),
      // Ingresos y egresos del día que afectan el arqueo (árbol del resumen).
      resumen: {
        ingresos: {
          total: aMonto(fondo + total + ingresosTotal),
          fondo: { total: aMonto(fondo), cajas: fondos._count },
          ventas: { total: aMonto(total), efectivo: aMonto(efectivo), qr: aMonto(qr), productos: aMonto(productos), servicios: aMonto(servicios) },
          otros: { total: aMonto(ingresosTotal), efectivo: aMonto(ingresosEfectivo), qr: aMonto(ingresosQr) },
          descuentos: aMonto(descuentos),
        },
        egresos: {
          total: aMonto(gastosTotal),
          gastos: { total: aMonto(gastosTotal), efectivo: aMonto(gastosEfectivo), qr: aMonto(gastosQr) },
        },
        saldo: {
          total: aMonto(fondo + total + ingresosTotal - gastosTotal),
          efectivo: aMonto(fondo + efectivo + ingresosEfectivo - gastosEfectivo),
          cuentas: aMonto(qr + ingresosQr - gastosQr),
        },
      },
      porServicio: [...porServicio.entries()]
        .map(([nombre, s]) => ({ nombre, cantidad: s.cantidad, total: aMonto(s.total) }))
        .sort((a, b) => Number(b.total) - Number(a.total)),
      porVendedor: [...vendedores.values()]
        .sort((a, b) => b.total - a.total)
        .map((v) => ({ ...v, total: aMonto(v.total), efectivo: aMonto(v.efectivo), qr: aMonto(v.qr) })),
    };
  }
}

/** Medianoche local del día (+N días). */
function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}
