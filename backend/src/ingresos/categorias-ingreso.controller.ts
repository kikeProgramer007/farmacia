import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequierePermiso } from '../auth/auth.decorators.js';
import { categoriaIngresoSchema, type CategoriaIngresoDto } from './ingresos.schemas.js';

// /api/categorias-ingreso
// Listar: cualquier usuario con sesión. Crear, editar y eliminar: permiso "ingresos".
// Eliminar no borra los ingresos: siguen mostrando su categoría.
@ApiTags('ingresos')
@ApiBearerAuth()
@Controller('categorias-ingreso')
export class CategoriasIngresoController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar() {
    const categorias = await this.prisma.categoriaIngreso.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { ingresos: { where: { anulado: false } } } } },
    });
    return categorias.map((c) => ({ id: c.id, nombre: c.nombre, ingresos: c._count.ingresos }));
  }

  @RequierePermiso('ingresos')
  @Post()
  crear(@Body({ schema: categoriaIngresoSchema }) dto: CategoriaIngresoDto) {
    return this.prisma.categoriaIngreso.create({ data: dto, select: { id: true, nombre: true } });
  }

  @RequierePermiso('ingresos')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: categoriaIngresoSchema }) dto: CategoriaIngresoDto) {
    await this.buscarActiva(id);
    return this.prisma.categoriaIngreso.update({ where: { id }, data: dto, select: { id: true, nombre: true } });
  }

  @RequierePermiso('ingresos')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActiva(id);
    await this.prisma.categoriaIngreso.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActiva(id: number) {
    const c = await this.prisma.categoriaIngreso.findFirst({ where: { id, activo: true } });
    if (!c) throw new NotFoundException('Categoría no encontrada');
    return c;
  }
}
