import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { aMonto } from '../common/dinero.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ArqueoQuery } from './caja.schemas.js';
import { partesDeSuma } from '../common/pago-mixto.js';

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

  /**
   * De qué caja es el arqueo. El administrador ve todo el día (o una caja si la elige); los demás
   * solo sus propias cajas: la abierta o, si no tiene, la última del día. null = todo el día.
   * Una caja con id 0 no existe: el arqueo sale en cero (usuario sin caja ese día).
   */
  private async cajaDelArqueo({ fecha, turnoId }: ArqueoQuery, usuario: UsuarioSesion) {
    const incluir = { usuario: { select: { id: true, nombre: true } } } as const;
    if (turnoId) {
      const turno = await this.prisma.cajaTurno.findUnique({ where: { id: turnoId }, include: incluir });
      if (!turno) throw new NotFoundException('Caja no encontrada');
      if (!usuario.esAdmin && turno.usuarioId !== usuario.id) throw new ForbiddenException('Solo puedes ver el arqueo de tus propias cajas.');
      return turno;
    }
    if (usuario.esAdmin) return null;
    const abierta = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, include: incluir });
    if (abierta) return abierta;
    const delDia = await this.prisma.cajaTurno.findFirst({
      where: { usuarioId: usuario.id, abiertaEn: { gte: inicioDelDia(fecha), lt: inicioDelDia(fecha, 1) } },
      orderBy: { id: 'desc' },
      include: incluir,
    });
    return delDia ?? { id: 0, usuarioId: usuario.id, abiertaEn: null, cerradaEn: null, usuario: { id: usuario.id, nombre: usuario.nombre } };
  }

  async arqueo(query: ArqueoQuery, usuario: UsuarioSesion) {
    const { fecha } = query;
    const caja = await this.cajaDelArqueo(query, usuario);
    // Con una caja elegida, todo se toma por el id de la caja (no por fecha) y no se filtra por vendedor.
    const porCaja = caja !== null;
    const turnoId = caja?.id ?? 0;
    const usuarioId = porCaja ? undefined : query.usuarioId;
    const rango = { gte: inicioDelDia(fecha), lt: inicioDelDia(fecha, 1) };
    const delDia: Prisma.VentaWhereInput = porCaja ? { activo: true, turnoId } : { activo: true, fecha: rango };
    const filtro: Prisma.VentaWhereInput = { ...delDia, ...(usuarioId ? { usuarioId } : {}) };

    const delDiaGastos: Prisma.GastoWhereInput = porCaja ? { anulado: false, turnoId } : { anulado: false, fecha: rango, ...(usuarioId ? { usuarioId } : {}) };
    const whereIngresos: Prisma.OtroIngresoWhereInput = porCaja ? { anulado: false, turnoId } : { anulado: false, fecha: rango, ...(usuarioId ? { usuarioId } : {}) };
    const whereFondos: Prisma.CajaTurnoWhereInput = porCaja ? { id: turnoId } : { abiertaEn: rango, ...(usuarioId ? { usuarioId } : {}) };
    const whereCompras: Prisma.CompraWhereInput = porCaja ? { anulada: false, turnoId } : { anulada: false, fecha: rango };
    const whereComprasCaja: Prisma.CompraWhereInput = porCaja ? { anulada: false, turnoId } : { anulada: false, turno: { abiertaEn: rango, ...(usuarioId ? { usuarioId } : {}) } };
    const [ventas, detalles, anuladas, todasDelDia, compras, gastos, fondos, otrosIngresos, comprasCaja] = await Promise.all([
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
      this.prisma.compra.aggregate({ where: whereCompras, _count: true, _sum: { totalCentavos: true } }),
      this.prisma.gasto.findMany({ where: delDiaGastos, select: { montoCentavos: true, montoQrCentavos: true, categoria: { select: { nombre: true } } } }),
      // Fondo de cambio de las cajas abiertas ese día (efectivo que ya estaba en el cajón).
      this.prisma.cajaTurno.aggregate({ where: whereFondos, _sum: { montoInicialCentavos: true, montoInicialQrCentavos: true }, _count: true }),
      this.prisma.otroIngreso.aggregate({
        where: whereIngresos,
        _sum: { montoCentavos: true, montoQrCentavos: true },
        _count: true,
      }),
      // Compras pagadas desde las cajas de ese día ("Descontar de caja"): efectivo del cajón y/o cuenta QR.
      this.prisma.compra.aggregate({
        where: whereComprasCaja,
        _count: true,
        _sum: { pagoEfectivoCentavos: true, pagoQrCentavos: true },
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
    // Efectivo y QR de cada gasto (un mixto aporta a los dos)
    const gastosQr = gastos.reduce((s, g) => s + g.montoQrCentavos, 0);
    const gastosEfectivo = gastosTotal - gastosQr;
    const fondo = fondos._sum.montoInicialCentavos ?? 0;
    const comprasEfectivo = comprasCaja._sum.pagoEfectivoCentavos ?? 0;
    const comprasQr = comprasCaja._sum.pagoQrCentavos ?? 0;
    const fondoQr = fondos._sum.montoInicialQrCentavos ?? 0;
    const partesIngresos = partesDeSuma(otrosIngresos._sum);
    const ingresosEfectivo = partesIngresos.efectivo;
    const ingresosQr = partesIngresos.qr;
    const ingresosTotal = partesIngresos.total;
    const ingresosCantidad = otrosIngresos._count;
    // Lo que debería haber en la cuenta QR (referencia)
    const qrEnCuenta = fondoQr + qr + ingresosQr - gastosQr - comprasQr;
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
      // Caja del arqueo; null = todo el día (solo el administrador)
      caja: caja
        ? { id: caja.id, usuario: caja.usuario, abiertaEn: caja.abiertaEn?.toISOString() ?? null, cerradaEn: caja.cerradaEn?.toISOString() ?? null }
        : null,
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
      // Compras pagadas con efectivo de la caja (restan del efectivo del cajón).
      comprasCaja: { cantidad: comprasCaja._count, total: aMonto(comprasEfectivo), qr: aMonto(comprasQr) },
      // Cuenta QR (referencia): saldo al abrir las cajas + entradas QR − salidas QR
      qrEnCuenta: aMonto(qrEnCuenta),
      // Gastos del día: los de efectivo salieron de la caja.
      gastos: {
        cantidad: gastos.length,
        total: aMonto(gastosTotal),
        efectivo: aMonto(gastosEfectivo),
        otros: aMonto(gastosTotal - gastosEfectivo),
        porCategoria: [...porCategoria.entries()].map(([nombre, c]) => ({ nombre, cantidad: c.cantidad, total: aMonto(c.total) })).sort((a, b) => Number(b.total) - Number(a.total)),
      },
      // Efectivo que debe haber de lo vendido hoy, ya descontados los gastos pagados con efectivo.
      efectivoNeto: aMonto(efectivo - gastosEfectivo - comprasEfectivo),
      // Ganancia de productos después de gastos (servicios no entran).
      gananciaNeta: aMonto(gananciaProductos - gastosTotal),
      // Otros ingresos del día (los de efectivo entraron a la caja).
      otrosIngresos: { cantidad: ingresosCantidad, total: aMonto(ingresosTotal), efectivo: aMonto(ingresosEfectivo) },
      // Efectivo que debe haber en el cajón: fondo + cobrado en efectivo + otros ingresos en efectivo − gastos en efectivo.
      efectivoEnCaja: aMonto(fondo + efectivo + ingresosEfectivo - gastosEfectivo - comprasEfectivo),
      // Ingresos y egresos del día que afectan el arqueo (árbol del resumen).
      resumen: {
        ingresos: {
          total: aMonto(fondo + fondoQr + total + ingresosTotal),
          fondo: { total: aMonto(fondo + fondoQr), efectivo: aMonto(fondo), qr: aMonto(fondoQr), cajas: fondos._count },
          ventas: { total: aMonto(total), efectivo: aMonto(efectivo), qr: aMonto(qr), productos: aMonto(productos), servicios: aMonto(servicios) },
          otros: { total: aMonto(ingresosTotal), efectivo: aMonto(ingresosEfectivo), qr: aMonto(ingresosQr) },
          descuentos: aMonto(descuentos),
        },
        egresos: {
          total: aMonto(gastosTotal + comprasEfectivo + comprasQr),
          gastos: { total: aMonto(gastosTotal), efectivo: aMonto(gastosEfectivo), qr: aMonto(gastosQr) },
          compras: { cantidad: comprasCaja._count, total: aMonto(comprasEfectivo + comprasQr), efectivo: aMonto(comprasEfectivo), qr: aMonto(comprasQr) },
        },
        saldo: {
          total: aMonto(fondo + fondoQr + total + ingresosTotal - gastosTotal - comprasEfectivo - comprasQr),
          efectivo: aMonto(fondo + efectivo + ingresosEfectivo - gastosEfectivo - comprasEfectivo),
          cuentas: aMonto(qrEnCuenta),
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

