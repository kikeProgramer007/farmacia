import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { aMonto } from '../common/dinero.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ArqueoQuery } from './caja.schemas.js';

/**
 * Arqueo de caja de un día: cuánto se vendió, cuánto se ganó y cómo se cobró.
 *
 * - Ganancia de productos = importe vendido (ya con descuento) − cantidad × costo del lote.
 * - Los servicios no tienen costo: su importe es ganancia completa.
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

    const [ventas, detalles, anuladas, todasDelDia, compras] = await Promise.all([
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
      ganancia: aMonto(gananciaProductos + servicios),
      // % de ganancia sobre lo vendido
      margen: total > 0 ? Math.round(((gananciaProductos + servicios) / total) * 1000) / 10 : 0,
      // Líneas de productos vendidas de lotes sin costo cargado: su ganancia sale inflada.
      lineasSinCosto,
      anuladas: { cantidad: anuladas._count, total: aMonto(anuladas._sum.totalCentavos ?? 0) },
      compras: { cantidad: compras._count, total: aMonto(compras._sum.totalCentavos ?? 0) },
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
