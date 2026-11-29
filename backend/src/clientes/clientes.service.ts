import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { paginar, type ListadoQuery } from '../common/paginacion.js';
import { CLIENTE_GENERAL_ID, type ClienteDto } from './clientes.schemas.js';

const campos = { id: true, nombre: true, telefono: true, direccion: true } satisfies Prisma.ClienteSelect;

@Injectable()
export class ClientesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: ListadoQuery) {
    const where: Prisma.ClienteWhereInput = { activo: true };
    if (query.q) {
      where.OR = [{ nombre: { contains: query.q } }, { telefono: { contains: query.q } }];
    }
    const [clientes, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({
        where,
        select: { ...campos, _count: { select: { ventas: { where: { activo: true, anulada: false } } } } },
        // El cliente general siempre primero, luego por nombre.
        orderBy: [{ id: 'asc' }],
        skip: (query.pagina - 1) * query.porPagina,
        take: query.porPagina,
      }),
      this.prisma.cliente.count({ where }),
    ]);
    const datos = clientes.map(({ _count, ...c }) => ({
      ...c,
      ventas: _count.ventas,
      esGeneral: c.id === CLIENTE_GENERAL_ID,
    }));
    return paginar(datos, total, query);
  }

  crear(dto: ClienteDto) {
    return this.prisma.cliente.create({ data: dto, select: campos });
  }

  async editar(id: number, dto: ClienteDto) {
    await this.buscarActivo(id);
    return this.prisma.cliente.update({ where: { id }, data: dto, select: campos });
  }

  async desactivar(id: number) {
    if (id === CLIENTE_GENERAL_ID) {
      throw new BadRequestException('El cliente "Público general" no se puede eliminar: se usa en las ventas sin cliente.');
    }
    await this.buscarActivo(id);
    // Borrado lógico: sus ventas anteriores siguen mostrando su nombre.
    await this.prisma.cliente.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const cliente = await this.prisma.cliente.findFirst({ where: { id, activo: true } });
    if (!cliente) throw new NotFoundException('Cliente no encontrado');
    return cliente;
  }
}
