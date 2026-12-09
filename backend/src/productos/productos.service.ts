import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EventosGateway } from '../eventos/eventos.gateway.js';
import type { Prisma } from '../generated/prisma/client.js';
import { aMonto } from '../common/dinero.js';
import { paginar } from '../common/paginacion.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import type { AjusteDto, CrearProductoDto, ExportarProductosQuery, ListadoProductosQuery, ProductoDto } from './productos.schemas.js';
import { MAXIMO_FILAS, filtro, type Exportable, type FiltroAplicado } from '../exportacion/exportacion.types.js';
import { urlImagen } from './producto-imagen.service.js';

const incluir = {
  tipo: { select: { id: true, nombre: true } },
  presentacion: { select: { id: true, nombre: true, nombreCorto: true } },
  laboratorio: { select: { id: true, nombre: true } },
} satisfies Prisma.ProductoInclude;

type ProductoConRelaciones = Prisma.ProductoGetPayload<{ include: typeof incluir }>;

@Injectable()
export class ProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
  ) {}

  private filtroListado(query: Omit<ListadoProductosQuery, 'pagina' | 'porPagina'>): Prisma.ProductoWhereInput {
    const minimo = this.prisma.producto.fields.stockMinimo;
    const condiciones: Prisma.ProductoWhereInput[] = [{ activo: true }];
    if (query.q) {
      condiciones.push({ OR: [{ codigo: { contains: query.q } }, { descripcion: { contains: query.q } }, { nombreGenerico: { contains: query.q } }] });
    }
    if (query.alerta) condiciones.push(filtroStock(query.alerta, minimo));
    if (query.stock === 'con_stock') condiciones.push({ existencia: { gt: 0 } });
    else if (query.stock) condiciones.push(filtroStock(query.stock, minimo));
    if (query.tipoIds.length) condiciones.push({ tipoId: { in: query.tipoIds } });
    if (query.presentacionIds.length) condiciones.push({ presentacionId: { in: query.presentacionIds } });
    if (query.laboratorioIds.length) condiciones.push({ laboratorioId: { in: query.laboratorioIds } });
    return { AND: condiciones };
  }

  async exportar(query: ExportarProductosQuery): Promise<Exportable> {
    const where = this.filtroListado(query);
    const nombres = { select: { nombre: true }, orderBy: { nombre: 'asc' } } as const;
    const [productos, tipos, presentaciones, laboratorios] = await Promise.all([
      this.prisma.producto.findMany({ where, include: incluir, orderBy: { descripcion: 'asc' }, take: MAXIMO_FILAS + 1 }),
      query.tipoIds.length ? this.prisma.tipo.findMany({ where: { id: { in: query.tipoIds } }, ...nombres }) : [],
      query.presentacionIds.length ? this.prisma.presentacion.findMany({ where: { id: { in: query.presentacionIds } }, ...nombres }) : [],
      query.laboratorioIds.length ? this.prisma.laboratorio.findMany({ where: { id: { in: query.laboratorioIds } }, ...nombres }) : [],
    ]);
    const ALERTA = { agotados: 'Agotados', stock_bajo: 'Stock bajo' } as const;
    const filtros: FiltroAplicado[] = [];
    filtro(filtros, 'Alerta', query.alerta ? ALERTA[query.alerta] : null);
    filtro(filtros, 'Stock', query.stock ? { ...ALERTA, con_stock: 'Con stock' }[query.stock] : null);
    const unidos = (registros: { nombre: string }[]) => registros.map((r) => r.nombre).join(', ');
    filtro(filtros, tipos.length > 1 ? 'Tipos' : 'Tipo', unidos(tipos));
    filtro(filtros, presentaciones.length > 1 ? 'Presentaciones' : 'Presentación', unidos(presentaciones));
    filtro(filtros, laboratorios.length > 1 ? 'Laboratorios' : 'Laboratorio', unidos(laboratorios));
    filtro(filtros, 'Búsqueda', query.q ? `"${query.q}"` : null);
    const lista = productos.slice(0, MAXIMO_FILAS).map(formatear);
    const estado = (p: (typeof lista)[number]) => (p.existencia <= 0 ? 'Agotado' : p.existencia <= p.stockMinimo ? 'Stock bajo' : 'OK');
    return {
      titulo: 'Catálogo de productos',
      archivo: 'productos',
      horizontal: true,
      filtros,
      columnas: [
        { titulo: 'Código', ancho: 15 },
        { titulo: 'Producto', ancho: 30 },
        { titulo: 'Genérico', ancho: 18 },
        { titulo: 'Tipo', ancho: 16 },
        { titulo: 'Presentación', ancho: 13 },
        { titulo: 'Laboratorio', ancho: 16 },
        { titulo: 'Compra (Bs)', ancho: 11, tipo: 'dinero' },
        { titulo: 'Venta (Bs)', ancho: 11, tipo: 'dinero' },
        { titulo: 'Stock (unid.)', ancho: 11, tipo: 'entero' },
        { titulo: 'Mínimo', ancho: 8, tipo: 'entero' },
        { titulo: 'Estado', ancho: 11 },
      ],
      filas: lista.map((p) => [
        p.codigo,
        p.descripcion,
        p.nombreGenerico,
        p.tipo.nombre,
        p.presentacion.nombreCorto || p.presentacion.nombre,
        p.laboratorio.nombre,
        p.precioCompraCentavos / 100,
        p.precioCentavos / 100,
        p.existencia,
        p.stockMinimo,
        estado(p),
      ]),
      resaltar: (f) => (f[10] === 'Agotado' ? 'rojo' : undefined),
      recortado: productos.length > MAXIMO_FILAS,
    };
  }

  async listar(query: ListadoProductosQuery) {
    const where = this.filtroListado(query);
    const [productos, total] = await this.prisma.$transaction([
      this.prisma.producto.findMany({
        where,
        include: incluir,
        orderBy: { id: 'desc' },
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.producto.count({ where }),
    ]);
    return paginar(productos.map(formatear), total, query);
  }

  async resumen() {
    const minimo = this.prisma.producto.fields.stockMinimo;
    const [total, agotados, stockBajo] = await Promise.all([
      this.prisma.producto.count({ where: { activo: true } }),
      this.prisma.producto.count({ where: { activo: true, ...filtroStock('agotados', minimo) } }),
      this.prisma.producto.count({ where: { activo: true, ...filtroStock('stock_bajo', minimo) } }),
    ]);
    return { total, agotados, stockBajo };
  }

  async obtener(id: number) {
    const producto = await this.prisma.producto.findFirst({ where: { id, activo: true }, include: incluir });
    if (!producto) throw new NotFoundException('Producto no encontrado');
    return formatear(producto);
  }

  async crear(dto: CrearProductoDto) {
    await this.validarReferencias(dto);
    await this.validarCodigo(dto.codigo);
    const id = await this.prisma.$transaction(async (tx) => {
      const producto = await tx.producto.create({
        data: { ...aDatos(dto), existencia: dto.stockInicial?.cantidad ?? 0 },
      });
      return producto.id;
    });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return this.obtener(id);
  }

  async editar(id: number, dto: ProductoDto) {
    await this.obtener(id);
    await this.validarReferencias(dto);
    await this.validarCodigo(dto.codigo, id);
    await this.prisma.producto.update({ where: { id }, data: aDatos(dto) });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return this.obtener(id);
  }

  async desactivar(id: number) {
    const producto = await this.obtener(id);
    if (producto.existencia > 0) {
      throw new ConflictException(
        `"${producto.descripcion}" todavía tiene ${producto.existencia} unidades en stock. Ajusta el stock a 0 (con el motivo) antes de eliminarlo.`,
      );
    }
    await this.prisma.producto.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return { ok: true };
  }

  /** Corrige el stock del producto dejando registro (rotura, conteo físico...). */
  async ajustar(productoId: number, dto: AjusteDto, usuario: UsuarioSesion) {
    await this.prisma.$transaction(async (tx) => {
      const producto = await tx.producto.findFirst({ where: { id: productoId, activo: true } });
      if (!producto) throw new NotFoundException('Producto no encontrado');
      const { count } = await tx.producto.updateMany({
        where: { id: productoId, existencia: { gte: Math.max(0, -dto.cantidad) } },
        data: { existencia: { increment: dto.cantidad } },
      });
      if (count === 0) {
        const actual = await tx.producto.findUniqueOrThrow({ where: { id: productoId }, select: { existencia: true } });
        throw new BadRequestException(`No puedes restar ${-dto.cantidad}: el producto tiene ${actual.existencia}.`);
      }
      await tx.ajusteInventario.create({ data: { productoId, usuarioId: usuario.id, cantidad: dto.cantidad, motivo: dto.motivo } });
    });
    this.eventos.emitir('productos:actualizados', { ids: [productoId], motivo: 'edicion' });
    return this.obtener(productoId);
  }

  private async validarCodigo(codigo: string, idActual?: number) {
    const existente = await this.prisma.producto.findUnique({ where: { codigo } });
    if (!existente || existente.id === idActual) return;
    throw new ConflictException(existente.activo ? 'El código ya existe' : 'El código pertenece a un producto desactivado');
  }

  private async validarReferencias(dto: ProductoDto) {
    const [tipo, presentacion, laboratorio] = await Promise.all([
      this.prisma.tipo.findFirst({ where: { id: dto.tipoId, activo: true } }),
      this.prisma.presentacion.findFirst({ where: { id: dto.presentacionId, activo: true } }),
      this.prisma.laboratorio.findFirst({ where: { id: dto.laboratorioId, activo: true } }),
    ]);
    if (!tipo) throw new BadRequestException('El tipo seleccionado no existe');
    if (!presentacion) throw new BadRequestException('La presentación seleccionada no existe');
    if (!laboratorio) throw new BadRequestException('El laboratorio seleccionado no existe');
  }
}

function filtroStock(alerta: 'agotados' | 'stock_bajo', stockMinimo: Prisma.IntFieldRefInput<'Producto'>): Prisma.ProductoWhereInput {
  if (alerta === 'agotados') return { existencia: { lte: 0 } };
  return { existencia: { gt: 0, lte: stockMinimo } };
}

function aDatos(dto: ProductoDto) {
  const vendeTira = dto.unidadesPorTira > 1 && dto.precioTira !== null;
  return {
    codigo: dto.codigo,
    descripcion: dto.descripcion,
    nombreGenerico: dto.nombreGenerico,
    precioCentavos: dto.precio,
    precioCompraCentavos: dto.precioCompra,
    stockMinimo: dto.stockMinimo,
    unidadesPorTira: vendeTira ? dto.unidadesPorTira : 0,
    precioTiraCentavos: vendeTira ? dto.precioTira : null,
    empaque: dto.empaque,
    tipoId: dto.tipoId,
    presentacionId: dto.presentacionId,
    laboratorioId: dto.laboratorioId,
  };
}

function formatear(p: ProductoConRelaciones) {
  return {
    id: p.id,
    codigo: p.codigo,
    descripcion: p.descripcion,
    nombreGenerico: p.nombreGenerico,
    precio: aMonto(p.precioCentavos),
    precioCentavos: p.precioCentavos,
    precioCompra: aMonto(p.precioCompraCentavos),
    precioCompraCentavos: p.precioCompraCentavos,
    existencia: p.existencia,
    stockMinimo: p.stockMinimo,
    unidadesPorTira: p.unidadesPorTira,
    precioTira: p.precioTiraCentavos === null ? null : aMonto(p.precioTiraCentavos),
    precioTiraCentavos: p.precioTiraCentavos,
    empaque: p.empaque,
    tipo: p.tipo,
    presentacion: p.presentacion,
    laboratorio: p.laboratorio,
    imagen: urlImagen(p.id, p.imagenVersion),
  };
}
