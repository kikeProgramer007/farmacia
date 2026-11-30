import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EventosGateway } from '../eventos/eventos.gateway.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import { urlImagen } from '../productos/producto-imagen.service.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { aMonto } from '../common/dinero.js';
import { paginar } from '../common/paginacion.js';
import { estadoLote, fechaCorta, loteConStock, ordenLotes, referenciaVencimiento } from '../inventario/inventario.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import type { ClienteDto } from '../clientes/clientes.schemas.js';
import type { AnularVentaDto, BuscarQuery, CrearVentaDto, ExportarVentasQuery, ListadoVentasQuery } from './ventas.schemas.js';
import { exigirCajaDelDia } from '../caja/control-caja.js';
import { MAXIMO_FILAS, filtro, periodoTexto, type Exportable, type FiltroAplicado } from '../exportacion/exportacion.types.js';

const detalleVenta = {
  cliente: { select: { id: true, nombre: true } },
  usuario: { select: { id: true, nombre: true } },
  anuladaPor: { select: { id: true, nombre: true } },
  detalles: {
    include: {
      producto: { select: { id: true, codigo: true } },
      lote: { select: { id: true, numero: true, vencimiento: true } },
      servicio: { select: { id: true } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.VentaInclude;

export type VentaCompleta = Prisma.VentaGetPayload<{ include: typeof detalleVenta }>;

@Injectable()
export class VentasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly configuracion: ConfiguracionService,
    private readonly notificaciones: NotificacionesService,
  ) {}

  /**
   * Buscador de la caja: cada producto con sus lotes con stock, el que vence primero
   * adelante y marcado (por_vencer / vencido) para venderlo antes.
   */
  async buscarProductos({ q }: BuscarQuery) {
    if (!q) return [];
    const ref = referenciaVencimiento(await this.configuracion.diasPorVencer());
    const productos = await this.prisma.producto.findMany({
      where: {
        activo: true,
        OR: [{ codigo: q }, { codigo: { startsWith: q } }, { descripcion: { contains: q } }],
      },
      include: {
        presentacion: { select: { nombreCorto: true } },
        laboratorio: { select: { nombre: true } },
        lotes: { where: loteConStock, orderBy: ordenLotes, select: { id: true, numero: true, vencimiento: true, existencia: true } },
      },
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
        precioCentavos: p.precioCentavos,
        unidadesPorEnvase: p.unidadesPorEnvase,
        // null = no se vende suelto
        precioUnidad: p.precioUnidadCentavos === null ? null : aMonto(p.precioUnidadCentavos),
        precioUnidadCentavos: p.precioUnidadCentavos,
        existencia: p.existencia,
        imagen: urlImagen(p.id, p.imagenVersion),
        coincidenciaExacta: p.codigo === q,
        lotes: p.lotes.map((l) => ({
          id: l.id,
          numero: l.numero,
          vencimiento: fechaCorta(l.vencimiento),
          existencia: l.existencia,
          estado: estadoLote(l.vencimiento, ref),
        })),
      }))
      .sort((a, b) => Number(b.coincidenciaExacta) - Number(a.coincidenciaExacta));
  }

  /** Clientes para el selector de la venta (no requiere el permiso "clientes"). */
  buscarClientes({ q }: BuscarQuery) {
    return this.prisma.cliente.findMany({
      where: { activo: true, ...(q ? { OR: [{ nombre: { contains: q } }, { telefono: { contains: q } }] } : {}) },
      select: { id: true, nombre: true, telefono: true },
      orderBy: [{ id: 'asc' }],
      take: 10,
    });
  }

  crearCliente(dto: ClienteDto) {
    return this.prisma.cliente.create({ data: dto, select: { id: true, nombre: true, telefono: true } });
  }

  async registrar(dto: CrearVentaDto, usuario: UsuarioSesion) {
    const itemsProducto = dto.items.filter((i) => i.tipo === 'producto');
    const itemsServicio = dto.items.filter((i) => i.tipo === 'servicio');
    const loteIds = itemsProducto.map((i) => i.loteId);
    const claves = itemsProducto.map((i) => `${i.loteId}-${i.fraccion}`);
    if (new Set(claves).size !== claves.length) {
      throw new BadRequestException('Hay un lote repetido en la venta: suma las cantidades en una sola línea.');
    }

    const venta = await this.prisma.$transaction(async (tx) => {
      // Se vende con la caja abierta: cada venta queda en el turno del vendedor.
      const turno = await tx.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, select: { id: true, abiertaEn: true } });
      if (!turno) throw new ConflictException({ message: 'Abre tu caja antes de vender.', codigo: 'CAJA_CERRADA' });
      await exigirCajaDelDia(tx, turno);

      const cliente = await tx.cliente.findFirst({ where: { id: dto.clienteId, activo: true } });
      if (!cliente) throw new BadRequestException('El cliente seleccionado no existe.');

      const [lotes, servicios] = await Promise.all([
        tx.lote.findMany({
          where: { id: { in: loteIds }, activo: true, producto: { activo: true } },
          include: { producto: { include: { presentacion: { select: { nombreCorto: true } } } } },
        }),
        tx.servicio.findMany({ where: { id: { in: itemsServicio.map((i) => i.servicioId) }, activo: true } }),
      ]);
      const lotePorId = new Map(lotes.map((l) => [l.id, l]));
      const servicioPorId = new Map(servicios.map((s) => [s.id, s]));
      const ref = referenciaVencimiento(0);

      // 1) Calcular cada línea con los precios de la base (nunca los del navegador, salvo el precio de un servicio).
      const lineas = dto.items.map((item) => {
        if (item.tipo === 'producto') {
          const lote = lotePorId.get(item.loteId);
          if (!lote) throw new BadRequestException('Uno de los productos ya no está disponible. Recarga la venta.');
          const nombre = `${lote.producto.descripcion} ${lote.producto.presentacion.nombreCorto}`.trim();
          if (estadoLote(lote.vencimiento, ref) === 'vencido') {
            throw new ConflictException(`El lote de "${nombre}" está vencido y no se puede vender.`);
          }
          // Envase completo o unidad suelta
          const porEnvase = lote.producto.unidadesPorEnvase;
          if (item.fraccion && (porEnvase <= 1 || lote.producto.precioUnidadCentavos === null)) {
            throw new BadRequestException(`"${nombre}" no se vende por unidad suelta.`);
          }
          const precio = item.fraccion ? lote.producto.precioUnidadCentavos! : lote.producto.precioCentavos;
          const unidadesPorItem = item.fraccion ? 1 : porEnvase;
          if (item.precioEsperado !== undefined && item.precioEsperado !== precio) {
            throw new ConflictException({
              message: `El precio de "${nombre}" cambió a Bs ${aMonto(precio)}. Se actualizó en la venta: revisa el total y vuelve a cobrar.`,
              codigo: 'PRECIO_CAMBIO',
            });
          }
          return linea(item, precio, item.fraccion ? `${lote.producto.descripcion} (unidad suelta)` : nombre, {
            productoId: lote.productoId,
            loteId: lote.id,
            fraccion: item.fraccion,
            unidades: item.cantidad * unidadesPorItem,
            costoCentavos: lote.costoCentavos * unidadesPorItem,
          });
        }
        const servicio = servicioPorId.get(item.servicioId);
        if (!servicio) throw new BadRequestException('Uno de los servicios ya no está disponible. Recarga la venta.');
        return linea(item, item.precio, servicio.nombre, { servicioId: servicio.id, costoCentavos: 0 });
      });

      // 2) Forma de pago: efectivo + QR = total.
      const total = lineas.reduce((suma, l) => suma + l.totalCentavos, 0);
      const pagoQr = dto.pago.metodo === 'qr' ? total : dto.pago.metodo === 'mixto' ? dto.pago.qr : 0;
      if (dto.pago.metodo === 'mixto' && (pagoQr <= 0 || pagoQr >= total)) {
        throw new BadRequestException('En pago mixto el monto por QR debe ser mayor a 0 y menor al total.');
      }
      const pagoEfectivo = total - pagoQr;
      const recibido = pagoEfectivo > 0 ? dto.importeRecibido : null;
      if (recibido !== null && recibido < pagoEfectivo) {
        throw new BadRequestException(`El efectivo recibido (Bs ${aMonto(recibido)}) es menor a lo que se paga en efectivo (Bs ${aMonto(pagoEfectivo)}).`);
      }

      // 3) Descontar stock del lote de forma atómica: solo si todavía alcanza.
      //    Si otra caja vendió esas unidades un instante antes, falla y se revierte todo.
      for (const l of lineas) {
        if (!l.loteId || !l.productoId) continue;
        const { count } = await tx.lote.updateMany({
          where: { id: l.loteId, activo: true, existencia: { gte: l.unidades } },
          data: { existencia: { decrement: l.unidades } },
        });
        if (count === 0) {
          const actual = await tx.lote.findUnique({ where: { id: l.loteId }, select: { existencia: true } });
          throw new ConflictException(`Stock insuficiente de "${l.descripcion}" en ese lote: quedan ${actual?.existencia ?? 0} unidades.`);
        }
        await tx.producto.update({ where: { id: l.productoId }, data: { existencia: { decrement: l.unidades } } });
      }

      // 4) Guardar la venta con su detalle.
      return tx.venta.create({
        data: {
          clienteId: cliente.id,
          usuarioId: usuario.id,
          turnoId: turno.id,
          totalCentavos: total,
          pagoEfectivoCentavos: pagoEfectivo,
          pagoQrCentavos: pagoQr,
          importeRecibidoCentavos: recibido,
          cambioCentavos: recibido === null ? null : recibido - pagoEfectivo,
          detalles: { create: lineas },
        },
        include: detalleVenta,
      });
    });

    // Avisar a todas las pantallas: cambió el stock y hay una venta nueva.
    const productoIds = [...new Set(venta.detalles.flatMap((d) => (d.productoId ? [d.productoId] : [])))];
    if (productoIds.length) this.eventos.emitir('productos:actualizados', { ids: productoIds, motivo: 'venta' });
    void this.notificaciones.productosAgotados(productoIds, usuario);
    this.eventos.emitir('venta:registrada', {
      id: venta.id,
      total: aMonto(venta.totalCentavos),
      cliente: venta.cliente.nombre,
      usuario: { id: usuario.id, nombre: usuario.nombre },
    });
    return formatearVenta(venta);
  }

  /**
   * Anula una venta: la marca (no se borra) y deja registrado quién, cuándo y por qué.
   * Si devolverStock es true, las unidades vuelven al MISMO lote del que salieron; si el
   * producto volvió dañado o abierto, no se tocan los lotes. Todo en una sola transacción.
   */
  async anular(id: number, dto: AnularVentaDto, usuario: UsuarioSesion) {
    const venta = await this.prisma.$transaction(async (tx) => {
      // Marcar solo si sigue vigente: si dos personas anulan a la vez, la segunda falla
      // y el stock no se devuelve dos veces.
      const { count } = await tx.venta.updateMany({
        where: { id, activo: true, anulada: false },
        data: { anulada: true, anuladaEn: new Date(), anuladaPorId: usuario.id, motivoAnulacion: textoMotivo(dto) },
      });
      if (count === 0) {
        const existe = await tx.venta.findFirst({ where: { id, activo: true }, select: { anulada: true } });
        if (!existe) throw new NotFoundException('Venta no encontrada');
        throw new ConflictException('Esta venta ya fue anulada.');
      }

      const detalles = dto.devolverStock
        ? await tx.detalleVenta.findMany({ where: { ventaId: id, productoId: { not: null } } })
        : [];
      for (const d of detalles) {
        const loteId = d.loteId ?? (await loteParaDevolucion(tx, d.productoId!));
        const unidades = d.unidades || d.cantidad;
        await tx.lote.update({ where: { id: loteId }, data: { existencia: { increment: unidades }, activo: true } });
        await tx.producto.update({ where: { id: d.productoId! }, data: { existencia: { increment: unidades } } });
      }
      return tx.venta.findUniqueOrThrow({ where: { id }, include: detalleVenta });
    });

    const productoIds = [...new Set(venta.detalles.flatMap((d) => (d.productoId ? [d.productoId] : [])))];
    if (productoIds.length) this.eventos.emitir('productos:actualizados', { ids: productoIds, motivo: 'anulacion' });
    this.eventos.emitir('venta:anulada', {
      id: venta.id,
      total: aMonto(venta.totalCentavos),
      usuario: { id: usuario.id, nombre: usuario.nombre },
    });
    void this.notificaciones.sistema({
      categoria: 'venta',
      titulo: `Venta N° ${String(venta.id).padStart(6, '0')} anulada (Bs ${aMonto(venta.totalCentavos)})`,
      mensaje: `${usuario.nombre}: ${venta.motivoAnulacion ?? ''}`,
      enlace: '/ventas',
      permiso: 'ventas',
      creadoPor: usuario,
    });
    return formatearVenta(venta);
  }

  /** Condiciones del historial (las mismas para la pantalla y para exportar). */
  private filtroListado(query: Omit<ListadoVentasQuery, 'pagina' | 'porPagina'>): Prisma.VentaWhereInput {
    const where: Prisma.VentaWhereInput = { activo: true };
    if (query.estado === 'validas') where.anulada = false;
    if (query.estado === 'anuladas') where.anulada = true;
    const PAGO: Record<'efectivo' | 'qr' | 'mixto', Prisma.VentaWhereInput> = {
      efectivo: { pagoQrCentavos: 0 },
      qr: { pagoQrCentavos: { gt: 0 }, pagoEfectivoCentavos: 0 },
      mixto: { pagoQrCentavos: { gt: 0 }, pagoEfectivoCentavos: { gt: 0 } },
    };
    if (query.metodos.length) where.AND = [{ OR: query.metodos.map((m) => PAGO[m]) }];
    if (query.usuarioIds.length) where.usuarioId = { in: query.usuarioIds };
    if (query.clienteId) where.clienteId = query.clienteId;
    if (query.q) {
      const id = Number(query.q.replace(/^#/, ''));
      where.OR = [{ cliente: { nombre: { contains: query.q } } }, ...(Number.isInteger(id) && id > 0 ? [{ id }] : [])];
    }
    if (query.desde || query.hasta) {
      where.fecha = {
        ...(query.desde ? { gte: inicioDelDia(query.desde) } : {}),
        ...(query.hasta ? { lt: inicioDelDia(query.hasta, 1) } : {}),
      };
    }
    return where;
  }

  /** Usuarios que pueden aparecer como vendedor (para el filtro del historial). */
  vendedores() {
    return this.prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } });
  }

  /** Historial completo con los filtros, listo para PDF o Excel. */
  async exportar(query: ExportarVentasQuery): Promise<Exportable> {
    const where = this.filtroListado(query);
    const [ventas, suma, vendedores, cliente] = await Promise.all([
      this.prisma.venta.findMany({
        where,
        include: { cliente: { select: { nombre: true } }, usuario: { select: { nombre: true } }, _count: { select: { detalles: true } } },
        orderBy: { id: 'desc' },
        take: MAXIMO_FILAS + 1,
      }),
      this.prisma.venta.aggregate({ where: { AND: [where, { anulada: false }] }, _sum: { totalCentavos: true }, _count: true }),
      query.usuarioIds.length ? this.prisma.usuario.findMany({ where: { id: { in: query.usuarioIds } }, select: { nombre: true }, orderBy: { nombre: 'asc' } }) : [],
      query.clienteId ? this.prisma.cliente.findUnique({ where: { id: query.clienteId }, select: { nombre: true } }) : null,
    ]);
    const PAGO = { efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' } as const;
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Estado', { todas: null, validas: 'Válidas', anuladas: 'Anuladas' }[query.estado]);
    filtro(filtros, 'Pago', query.metodos.map((m) => PAGO[m]).join(', '));
    filtro(filtros, vendedores.length > 1 ? 'Vendedores' : 'Vendedor', vendedores.map((v) => v.nombre).join(', '));
    filtro(filtros, 'Cliente', cliente?.nombre);
    filtro(filtros, 'Período', periodoTexto(query.desde, query.hasta));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = ventas.slice(0, MAXIMO_FILAS);
    const totalBs = (suma._sum.totalCentavos ?? 0) / 100;
    return {
      titulo: 'Historial de ventas',
      archivo: 'ventas',
      filtros,
      resumen: [
        { etiqueta: 'Total vendido', valor: `Bs ${totalBs.toFixed(2)}` },
        { etiqueta: 'Ventas válidas', valor: String(suma._count) },
        { etiqueta: 'Anuladas', valor: String(lista.filter((v) => v.anulada).length) },
      ],
      columnas: [
        { titulo: 'N°', ancho: 8, tipo: 'entero' },
        { titulo: 'Fecha', ancho: 16, tipo: 'fechaHora' },
        { titulo: 'Cliente', ancho: 26 },
        { titulo: 'Vendedor', ancho: 20 },
        { titulo: 'Ítems', ancho: 7, tipo: 'entero' },
        { titulo: 'Pago', ancho: 9 },
        { titulo: 'Total (Bs)', ancho: 12, tipo: 'dinero' },
        { titulo: 'Estado', ancho: 10 },
      ],
      filas: lista.map((v) => [v.id, v.fecha, v.cliente.nombre, v.usuario.nombre, v._count.detalles, PAGO[metodoPago(v)], v.totalCentavos / 100, v.anulada ? 'Anulada' : 'Válida']),
      pie: [null, null, null, null, null, 'Total', totalBs, null],
      resaltar: (f) => (f[7] === 'Anulada' ? 'gris' : undefined),
      recortado: ventas.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoVentasQuery) {
    const where = this.filtroListado(query);
    const [ventas, total, suma] = await this.prisma.$transaction([
      this.prisma.venta.findMany({
        where,
        include: { cliente: { select: { nombre: true } }, usuario: { select: { nombre: true } }, _count: { select: { detalles: true } } },
        orderBy: { id: 'desc' },
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.venta.count({ where }),
      // El total vendido nunca incluye ventas anuladas.
      this.prisma.venta.aggregate({ where: { AND: [where, { anulada: false }] }, _sum: { totalCentavos: true }, _count: true }),
    ]);
    const datos = ventas.map((v) => ({
      id: v.id,
      fecha: v.fecha.toISOString(),
      cliente: v.cliente.nombre,
      usuario: v.usuario.nombre,
      productos: v._count.detalles,
      total: aMonto(v.totalCentavos),
      metodoPago: metodoPago(v),
      anulada: v.anulada,
    }));
    // totalVendido: suma de todas las ventas del filtro (no solo de esta página).
    return { ...paginar(datos, total, query), totalVendido: aMonto(suma._sum.totalCentavos ?? 0), ventasValidas: suma._count };
  }

  /** Ventas del vendedor en su turno abierto (o de hoy si no tiene turno): para reimprimir tickets. */
  async mias(usuario: UsuarioSesion) {
    const turno = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, select: { id: true } });
    const hoy = new Date();
    const ventas = await this.prisma.venta.findMany({
      where: turno
        ? { turnoId: turno.id, activo: true }
        : { usuarioId: usuario.id, activo: true, fecha: { gte: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) } },
      include: { cliente: { select: { nombre: true } }, _count: { select: { detalles: true } } },
      orderBy: { id: 'desc' },
      take: 200,
    });
    return ventas.map((v) => ({
      id: v.id,
      fecha: v.fecha.toISOString(),
      cliente: v.cliente.nombre,
      productos: v._count.detalles,
      total: aMonto(v.totalCentavos),
      metodoPago: metodoPago(v),
      anulada: v.anulada,
    }));
  }

  async obtener(id: number) {
    return formatearVenta(await this.obtenerCompleta(id));
  }

  async obtenerCompleta(id: number): Promise<VentaCompleta> {
    const venta = await this.prisma.venta.findFirst({ where: { id, activo: true }, include: detalleVenta });
    if (!venta) throw new NotFoundException('Venta no encontrada');
    return venta;
  }
}

type DatosLinea = { productoId?: number; loteId?: number; servicioId?: number; fraccion?: boolean; unidades?: number; costoCentavos: number };

function linea(item: { cantidad: number; descuento: number }, precio: number, descripcion: string, datos: DatosLinea) {
  const subtotal = precio * item.cantidad;
  if (item.descuento > subtotal) {
    throw new BadRequestException(`El descuento de "${descripcion}" supera el importe de la línea.`);
  }
  return {
    unidades: 0,
    ...datos,
    descripcion,
    cantidad: item.cantidad,
    precioCentavos: precio,
    descuentoCentavos: item.descuento,
    totalCentavos: subtotal - item.descuento,
  };
}

/**
 * Ventas registradas antes de los lotes no saben de qué lote salieron:
 * se devuelven al lote más reciente del producto (o a uno nuevo si no tiene).
 */
async function loteParaDevolucion(tx: Prisma.TransactionClient, productoId: number): Promise<number> {
  const lote = await tx.lote.findFirst({ where: { productoId, activo: true }, orderBy: { id: 'desc' } });
  if (lote) return lote.id;
  const nuevo = await tx.lote.create({ data: { productoId, cantidadInicial: 0, existencia: 0, costoCentavos: 0 } });
  return nuevo.id;
}

export function metodoPago(v: { pagoEfectivoCentavos: number; pagoQrCentavos: number }): 'efectivo' | 'qr' | 'mixto' {
  if (v.pagoQrCentavos > 0 && v.pagoEfectivoCentavos > 0) return 'mixto';
  return v.pagoQrCentavos > 0 ? 'qr' : 'efectivo';
}

function formatearVenta(v: VentaCompleta) {
  return {
    id: v.id,
    fecha: v.fecha.toISOString(),
    cliente: v.cliente,
    usuario: v.usuario,
    total: aMonto(v.totalCentavos),
    pago: { metodo: metodoPago(v), efectivo: aMonto(v.pagoEfectivoCentavos), qr: aMonto(v.pagoQrCentavos) },
    importeRecibido: v.importeRecibidoCentavos === null ? null : aMonto(v.importeRecibidoCentavos),
    cambio: v.cambioCentavos === null ? null : aMonto(v.cambioCentavos),
    anulacion:
      v.anulada && v.anuladaEn
        ? { fecha: v.anuladaEn.toISOString(), motivo: v.motivoAnulacion ?? '', usuario: v.anuladaPor }
        : null,
    detalles: v.detalles.map((d) => ({
      id: d.id,
      tipo: d.servicioId ? ('servicio' as const) : ('producto' as const),
      descripcion: d.descripcion,
      codigo: d.producto?.codigo ?? '',
      lote: d.lote ? { id: d.lote.id, numero: d.lote.numero, vencimiento: fechaCorta(d.lote.vencimiento) } : null,
      fraccion: d.fraccion,
      cantidad: d.cantidad,
      precio: aMonto(d.precioCentavos),
      descuento: aMonto(d.descuentoCentavos),
      total: aMonto(d.totalCentavos),
    })),
  };
}

/** Medianoche local del día indicado (+N días), para filtrar por fecha de venta. */
function inicioDelDia(fecha: string, sumarDias = 0): Date {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d + sumarDias);
}

// "Devolución del cliente: trajo la caja sin abrir" (+ aviso si no volvió al inventario).
function textoMotivo(dto: AnularVentaDto): string {
  const base = `${dto.tipo}: ${dto.descripcion}`;
  return dto.devolverStock ? base : `${base} (no se devolvió al inventario)`;
}
