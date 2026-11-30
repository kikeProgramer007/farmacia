import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EventosGateway } from '../eventos/eventos.gateway.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { aMonto } from '../common/dinero.js';
import { paginar } from '../common/paginacion.js';
import { fechaCorta, sincronizarExistencia } from '../inventario/inventario.js';
import { crearLote } from '../productos/productos.service.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import type { AnularCompraDto, BuscarQuery, CrearCompraDto, ListadoComprasQuery } from './compras.schemas.js';

const detalleCompra = {
  usuario: { select: { id: true, nombre: true } },
  proveedor: { select: { id: true, nombre: true } },
  anuladaPor: { select: { id: true, nombre: true } },
  lotes: {
    include: {
      producto: { select: { id: true, codigo: true, descripcion: true, unidadesPorEnvase: true, presentacion: { select: { nombreCorto: true } } } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.CompraInclude;

type CompraCompleta = Prisma.CompraGetPayload<{ include: typeof detalleCompra }>;

/**
 * Compras / ingreso de mercadería. Cada línea crea un lote con su vencimiento y costo.
 * Registrar: permiso "compras" (también el vendedor, para compras de emergencia).
 * Anular: solo el administrador, y solo si todavía no se vendió ni ajustó nada de sus lotes.
 */
@Injectable()
export class ComprasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly notificaciones: NotificacionesService,
  ) {}

  /** Buscador de productos del formulario de compra (no requiere el permiso "productos"). */
  async buscarProductos({ q }: BuscarQuery) {
    if (!q) return [];
    const productos = await this.prisma.producto.findMany({
      where: { activo: true, OR: [{ codigo: q }, { codigo: { startsWith: q } }, { descripcion: { contains: q } }] },
      include: { presentacion: { select: { nombreCorto: true } }, laboratorio: { select: { nombre: true } } },
      orderBy: { descripcion: 'asc' },
      take: 15,
    });
    return productos
      .map((p) => ({
        id: p.id,
        codigo: p.codigo,
        descripcion: p.descripcion,
        presentacion: p.presentacion.nombreCorto,
        laboratorio: p.laboratorio.nombre,
        precio: aMonto(p.precioCentavos),
        existencia: p.existencia,
        unidadesPorEnvase: p.unidadesPorEnvase,
        exacto: p.codigo === q,
      }))
      .sort((a, b) => Number(b.exacto) - Number(a.exacto));
  }

  async registrar(dto: CrearCompraDto, usuario: UsuarioSesion) {
    const ids = dto.items.map((i) => i.productoId);
    const compra = await this.prisma.$transaction(async (tx) => {
      const productos = await tx.producto.findMany({ where: { id: { in: ids }, activo: true }, select: { id: true, unidadesPorEnvase: true } });
      const envase = new Map(productos.map((p) => [p.id, p.unidadesPorEnvase]));
      if (new Set(productos.map((p) => p.id)).size !== new Set(ids).size) {
        throw new BadRequestException('Uno de los productos ya no existe. Recarga la compra.');
      }
      if (dto.proveedorId !== null) {
        const proveedor = await tx.proveedor.findFirst({ where: { id: dto.proveedorId, activo: true } });
        if (!proveedor) throw new BadRequestException('El proveedor seleccionado no existe.');
      }
      const total = dto.items.reduce((s, i) => s + i.cantidad * i.costo, 0);
      const creada = await tx.compra.create({
        data: { usuarioId: usuario.id, proveedorId: dto.proveedorId, documento: dto.documento, observacion: dto.observacion, totalCentavos: total },
      });
      for (const item of dto.items) {
        await crearLote(tx, item.productoId, item, creada.id, envase.get(item.productoId) ?? 1);
        if (item.precioVenta !== null) {
          await tx.producto.update({ where: { id: item.productoId }, data: { precioCentavos: item.precioVenta } });
        }
      }
      await sincronizarExistencia(tx, ids);
      return tx.compra.findUniqueOrThrow({ where: { id: creada.id }, include: detalleCompra });
    });
    this.eventos.emitir('productos:actualizados', { ids, motivo: 'compra' });
    // Una compra cargada por un vendedor (de emergencia) se avisa al administrador.
    if (!usuario.esAdmin) {
      void this.notificaciones.sistema({
        categoria: 'compra',
        titulo: `${usuario.nombre} registró una compra (Bs ${aMonto(compra.totalCentavos)})`,
        mensaje: `Compra N° ${String(compra.id).padStart(5, '0')} con ${compra.lotes.length} producto(s). Revisa costos y precios.`,
        enlace: '/compras',
        permiso: 'configuracion',
        creadoPor: usuario,
      });
    }
    return formatear(compra);
  }

  async listar(query: ListadoComprasQuery) {
    const where: Prisma.CompraWhereInput = {};
    if (query.q) {
      const id = Number(query.q.replace(/^#/, ''));
      where.OR = [
        { proveedor: { nombre: { contains: query.q } } },
        { documento: { contains: query.q } },
        { lotes: { some: { producto: { descripcion: { contains: query.q } } } } },
        ...(Number.isInteger(id) && id > 0 ? [{ id }] : []),
      ];
    }
    if (query.desde || query.hasta) {
      where.fecha = {
        ...(query.desde ? { gte: inicioDelDia(query.desde) } : {}),
        ...(query.hasta ? { lt: inicioDelDia(query.hasta, 1) } : {}),
      };
    }
    const [compras, total, suma] = await this.prisma.$transaction([
      this.prisma.compra.findMany({
        where,
        include: { usuario: { select: { nombre: true } }, proveedor: { select: { nombre: true } }, _count: { select: { lotes: true } } },
        orderBy: { id: 'desc' },
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.compra.count({ where }),
      this.prisma.compra.aggregate({ where: { AND: [where, { anulada: false }] }, _sum: { totalCentavos: true } }),
    ]);
    const datos = compras.map((c) => ({
      id: c.id,
      fecha: c.fecha.toISOString(),
      proveedor: c.proveedor?.nombre ?? '',
      documento: c.documento,
      usuario: c.usuario.nombre,
      productos: c._count.lotes,
      total: aMonto(c.totalCentavos),
      anulada: c.anulada,
    }));
    return { ...paginar(datos, total, query), totalComprado: aMonto(suma._sum.totalCentavos ?? 0) };
  }

  async obtener(id: number) {
    const compra = await this.prisma.compra.findUnique({ where: { id }, include: detalleCompra });
    if (!compra) throw new NotFoundException('Compra no encontrada');
    return formatear(compra);
  }

  async anular(id: number, dto: AnularCompraDto, usuario: UsuarioSesion) {
    if (!usuario.esAdmin) throw new ForbiddenException('Solo el administrador puede anular compras.');
    const compra = await this.prisma.$transaction(async (tx) => {
      const actual = await tx.compra.findUnique({ where: { id }, include: { lotes: true } });
      if (!actual) throw new NotFoundException('Compra no encontrada');
      if (actual.anulada) throw new ConflictException('Esta compra ya fue anulada.');
      const usados = actual.lotes.filter((l) => l.existencia !== l.cantidadInicial);
      if (usados.length > 0) {
        throw new ConflictException(
          'Ya se vendieron o ajustaron unidades de esta compra, no se puede anular. Corrige el stock con un ajuste de inventario.',
        );
      }
      // Solo si los lotes siguen intactos (protege contra una venta que entre justo ahora).
      for (const l of actual.lotes) {
        const { count } = await tx.lote.updateMany({
          where: { id: l.id, activo: true, existencia: l.cantidadInicial },
          data: { activo: false },
        });
        if (count === 0) throw new ConflictException('Se acaba de vender un producto de esta compra. Vuelve a intentarlo.');
      }
      await tx.compra.update({
        where: { id },
        data: { anulada: true, anuladaEn: new Date(), anuladaPorId: usuario.id, motivoAnulacion: `${dto.tipo}: ${dto.descripcion}` },
      });
      await sincronizarExistencia(tx, actual.lotes.map((l) => l.productoId));
      return tx.compra.findUniqueOrThrow({ where: { id }, include: detalleCompra });
    });
    this.eventos.emitir('productos:actualizados', { ids: compra.lotes.map((l) => l.productoId), motivo: 'compra' });
    void this.notificaciones.sistema({
      categoria: 'compra',
      titulo: `Compra N° ${String(compra.id).padStart(5, '0')} anulada (Bs ${aMonto(compra.totalCentavos)})`,
      mensaje: `${usuario.nombre}: ${compra.motivoAnulacion ?? ''}`,
      enlace: '/compras',
      permiso: 'compras',
      creadoPor: usuario,
    });
    return formatear(compra);
  }
}

function formatear(c: CompraCompleta) {
  return {
    id: c.id,
    fecha: c.fecha.toISOString(),
    proveedor: c.proveedor,
    documento: c.documento,
    observacion: c.observacion,
    usuario: c.usuario,
    total: aMonto(c.totalCentavos),
    anulacion:
      c.anulada && c.anuladaEn ? { fecha: c.anuladaEn.toISOString(), motivo: c.motivoAnulacion ?? '', usuario: c.anuladaPor } : null,
    items: c.lotes.map((l) => {
      // El lote guarda unidades; la compra se muestra por envase (como se cargó).
      const n = l.producto.unidadesPorEnvase;
      const envases = l.cantidadInicial / n;
      return {
        loteId: l.id,
        producto: { id: l.producto.id, codigo: l.producto.codigo, descripcion: l.producto.descripcion, presentacion: l.producto.presentacion.nombreCorto },
        numero: l.numero,
        vencimiento: fechaCorta(l.vencimiento),
        unidadesPorEnvase: n,
        cantidad: Number.isInteger(envases) ? envases : l.cantidadInicial,
        unidades: l.cantidadInicial,
        existencia: l.existencia,
        costo: aMonto(l.costoCentavos * n),
        subtotal: aMonto(l.costoCentavos * l.cantidadInicial),
      };
    }),
  };
}

function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}
