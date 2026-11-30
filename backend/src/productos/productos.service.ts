import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EventosGateway } from '../eventos/eventos.gateway.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { aMonto } from '../common/dinero.js';
import { paginar } from '../common/paginacion.js';
import { fechaADate } from '../common/fechas.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import {
  estadoLote,
  fechaCorta,
  filtroAlerta,
  loteConStock,
  ordenLotes,
  referenciaVencimiento,
  sincronizarExistencia,
} from '../inventario/inventario.js';
import type { AjusteDto, CrearProductoDto, ListadoProductosQuery, NuevoLoteDto, ProductoDto } from './productos.schemas.js';
import { urlImagen } from './producto-imagen.service.js';

const incluir = {
  tipo: { select: { id: true, nombre: true } },
  presentacion: { select: { id: true, nombre: true, nombreCorto: true } },
  laboratorio: { select: { id: true, nombre: true } },
  // Lotes con stock, el que vence primero adelante: de aquí sale el próximo vencimiento.
  lotes: { where: loteConStock, orderBy: ordenLotes, select: { vencimiento: true } },
} satisfies Prisma.ProductoInclude;

type ProductoConRelaciones = Prisma.ProductoGetPayload<{ include: typeof incluir }>;
type Referencia = ReturnType<typeof referenciaVencimiento>;

@Injectable()
export class ProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosGateway,
    private readonly configuracion: ConfiguracionService,
  ) {}

  async listar(query: ListadoProductosQuery) {
    const ref = await this.referencia();
    const where: Prisma.ProductoWhereInput = { activo: true };
    if (query.q) {
      where.OR = [{ codigo: { contains: query.q } }, { descripcion: { contains: query.q } }];
    }
    if (query.alerta) Object.assign(where, filtroAlerta(query.alerta, ref, this.prisma.producto.fields.stockMinimo));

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
    return paginar(productos.map((p) => formatear(p, ref)), total, query);
  }

  /** Contadores para los indicadores del inicio y de la pantalla de productos. */
  async resumen() {
    const dias = await this.configuracion.diasPorVencer();
    const ref = referenciaVencimiento(dias);
    const minimo = this.prisma.producto.fields.stockMinimo;
    const contar = (alerta: Parameters<typeof filtroAlerta>[0]) =>
      this.prisma.producto.count({ where: { activo: true, ...filtroAlerta(alerta, ref, minimo) } });
    const [total, agotados, stockBajo, porVencer, vencidos] = await Promise.all([
      this.prisma.producto.count({ where: { activo: true } }),
      contar('agotados'),
      contar('stock_bajo'),
      contar('por_vencer'),
      contar('vencidos'),
    ]);
    return { total, agotados, stockBajo, porVencer, vencidos, diasPorVencer: dias };
  }

  async obtener(id: number) {
    const producto = await this.prisma.producto.findFirst({ where: { id, activo: true }, include: incluir });
    if (!producto) throw new NotFoundException('Producto no encontrado');
    return formatear(producto, await this.referencia());
  }

  async crear(dto: CrearProductoDto) {
    await this.validarReferencias(dto);
    await this.validarCodigo(dto.codigo);
    const id = await this.prisma.$transaction(async (tx) => {
      const producto = await tx.producto.create({ data: aDatos(dto) });
      if (dto.stockInicial) await crearLote(tx, producto.id, dto.stockInicial, null, dto.unidadesPorEnvase);
      await sincronizarExistencia(tx, [producto.id]);
      return producto.id;
    });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return this.obtener(id);
  }

  async editar(id: number, dto: ProductoDto) {
    const actual = await this.obtener(id);
    await this.validarReferencias(dto);
    await this.validarCodigo(dto.codigo, id);
    await this.prisma.$transaction(async (tx) => {
      if (dto.unidadesPorEnvase !== actual.unidadesPorEnvase && actual.existencia > 0) {
        // Caso común: se registró por caja y ahora se quiere vender suelto. El stock que había
        // eran cajas: se pasa a unidades (y el costo por caja a costo por unidad).
        if (actual.unidadesPorEnvase !== 1) {
          throw new ConflictException(
            `No se pueden cambiar las unidades del envase con ${actual.existencia} unidades en stock. Ajusta el stock a 0 primero.`,
          );
        }
        const factor = dto.unidadesPorEnvase;
        const lotes = await tx.lote.findMany({ where: { productoId: id } });
        for (const l of lotes) {
          await tx.lote.update({
            where: { id: l.id },
            data: { existencia: l.existencia * factor, cantidadInicial: l.cantidadInicial * factor, costoCentavos: Math.round(l.costoCentavos / factor) },
          });
        }
        await sincronizarExistencia(tx, [id]);
      }
      await tx.producto.update({ where: { id }, data: aDatos(dto) });
    });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return this.obtener(id);
  }

  async desactivar(id: number) {
    const producto = await this.obtener(id);
    if (producto.existencia > 0) {
      throw new ConflictException(
        `"${producto.descripcion}" todavía tiene ${producto.existencia} unidades en stock. Ajusta sus lotes a 0 (con el motivo) antes de eliminarlo.`,
      );
    }
    await this.prisma.producto.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    this.eventos.emitir('productos:actualizados', { ids: [id], motivo: 'edicion' });
    return { ok: true };
  }

  /** Lotes con stock del producto, el que vence primero arriba. */
  async lotes(id: number) {
    await this.obtener(id);
    const ref = await this.referencia();
    const lotes = await this.prisma.lote.findMany({
      where: { productoId: id, ...loteConStock },
      orderBy: ordenLotes,
      include: { compra: { select: { id: true, documento: true, fecha: true, proveedor: { select: { nombre: true } } } } },
    });
    return lotes.map((l) => ({
      id: l.id,
      numero: l.numero,
      vencimiento: fechaCorta(l.vencimiento),
      estado: estadoLote(l.vencimiento, ref),
      existencia: l.existencia,
      cantidadInicial: l.cantidadInicial,
      // Costo por unidad (si el envase trae varias, también por envase)
      costo: aMonto(l.costoCentavos),
      ingreso: l.creadoEn.toISOString(),
      compra: l.compra
        ? { id: l.compra.id, documento: l.compra.documento, proveedor: l.compra.proveedor?.nombre ?? '', fecha: l.compra.fecha.toISOString() }
        : null,
    }));
  }

  /** Corrige el stock de un lote dejando registro (rotura, vencido retirado, conteo físico...). */
  async ajustar(productoId: number, loteId: number, dto: AjusteDto, usuario: UsuarioSesion) {
    await this.prisma.$transaction(async (tx) => {
      const lote = await tx.lote.findFirst({ where: { id: loteId, productoId, activo: true } });
      if (!lote) throw new NotFoundException('Lote no encontrado');
      // Restar solo si alcanza (protege contra una venta simultánea del mismo lote).
      const { count } = await tx.lote.updateMany({
        where: { id: loteId, existencia: { gte: Math.max(0, -dto.cantidad) } },
        data: { existencia: { increment: dto.cantidad } },
      });
      if (count === 0) {
        const actual = await tx.lote.findUniqueOrThrow({ where: { id: loteId }, select: { existencia: true } });
        throw new BadRequestException(`No puedes restar ${-dto.cantidad}: el lote tiene ${actual.existencia}.`);
      }
      await tx.ajusteInventario.create({ data: { loteId, usuarioId: usuario.id, cantidad: dto.cantidad, motivo: dto.motivo } });
      await sincronizarExistencia(tx, [productoId]);
    });
    this.eventos.emitir('productos:actualizados', { ids: [productoId], motivo: 'edicion' });
    return this.lotes(productoId);
  }

  private async referencia(): Promise<Referencia> {
    return referenciaVencimiento(await this.configuracion.diasPorVencer());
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

/**
 * Crea un lote (stock inicial o línea de compra). La cantidad y el costo llegan por ENVASE
 * y se guardan por UNIDAD. No sincroniza la existencia: lo hace quien llama.
 */
export function crearLote(tx: Prisma.TransactionClient, productoId: number, lote: NuevoLoteDto, compraId: number | null, unidadesPorEnvase: number) {
  const unidades = lote.cantidad * unidadesPorEnvase;
  return tx.lote.create({
    data: {
      productoId,
      compraId,
      numero: lote.numero,
      vencimiento: lote.vencimiento ? fechaADate(lote.vencimiento) : null,
      cantidadInicial: unidades,
      existencia: unidades,
      costoCentavos: Math.round(lote.costo / unidadesPorEnvase),
    },
  });
}

function aDatos(dto: ProductoDto) {
  return {
    codigo: dto.codigo,
    descripcion: dto.descripcion,
    precioCentavos: dto.precio,
    stockMinimo: dto.stockMinimo,
    unidadesPorEnvase: dto.unidadesPorEnvase,
    precioUnidadCentavos: dto.unidadesPorEnvase > 1 ? dto.precioUnidad : null,
    tipoId: dto.tipoId,
    presentacionId: dto.presentacionId,
    laboratorioId: dto.laboratorioId,
  };
}

function formatear(p: ProductoConRelaciones, ref: Referencia) {
  const estados = p.lotes.map((l) => estadoLote(l.vencimiento, ref));
  const proximo = p.lotes.find((l) => l.vencimiento)?.vencimiento ?? null;
  return {
    id: p.id,
    codigo: p.codigo,
    descripcion: p.descripcion,
    precio: aMonto(p.precioCentavos),
    precioCentavos: p.precioCentavos,
    existencia: p.existencia,
    stockMinimo: p.stockMinimo,
    unidadesPorEnvase: p.unidadesPorEnvase,
    precioUnidad: p.precioUnidadCentavos === null ? null : aMonto(p.precioUnidadCentavos),
    // Vencimiento del lote que vence primero (null si ninguno controla vencimiento)
    proximoVencimiento: fechaCorta(proximo),
    // La peor situación entre sus lotes con stock
    alertaVencimiento: estados.includes('vencido') ? 'vencido' : estados.includes('por_vencer') ? 'por_vencer' : null,
    lotesConStock: p.lotes.length,
    tipo: p.tipo,
    presentacion: p.presentacion,
    laboratorio: p.laboratorio,
    imagen: urlImagen(p.id, p.imagenVersion),
  };
}
