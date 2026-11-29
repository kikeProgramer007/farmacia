import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequierePermiso } from '../auth/auth.decorators.js';
import { aMonto, montoSchema } from '../common/dinero.js';

const servicioSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  // Precio sugerido; en caja se puede cambiar. 0 = se define al cobrar.
  precio: montoSchema('Ingresa un precio válido'),
});
type ServicioDto = z.infer<typeof servicioSchema>;

// /api/servicios
// Listar: cualquier usuario con sesión (lo usa la caja).
// Crear, editar y desactivar: permiso "servicios".
@ApiTags('servicios')
@ApiBearerAuth()
@Controller('servicios')
export class ServiciosController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar() {
    const servicios = await this.prisma.servicio.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
    return servicios.map(formatear);
  }

  @RequierePermiso('servicios')
  @Post()
  async crear(@Body({ schema: servicioSchema }) dto: ServicioDto) {
    return formatear(await this.prisma.servicio.create({ data: { nombre: dto.nombre, precioCentavos: dto.precio } }));
  }

  @RequierePermiso('servicios')
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: servicioSchema }) dto: ServicioDto) {
    await this.buscarActivo(id);
    return formatear(await this.prisma.servicio.update({ where: { id }, data: { nombre: dto.nombre, precioCentavos: dto.precio } }));
  }

  // Las ventas anteriores conservan el nombre del servicio, por eso siempre se puede desactivar.
  @RequierePermiso('servicios')
  @Delete(':id')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    await this.buscarActivo(id);
    await this.prisma.servicio.update({ where: { id }, data: { activo: false, eliminadoEn: new Date() } });
    return { ok: true };
  }

  private async buscarActivo(id: number) {
    const servicio = await this.prisma.servicio.findFirst({ where: { id, activo: true } });
    if (!servicio) throw new NotFoundException('Servicio no encontrado');
    return servicio;
  }
}

function formatear(s: { id: number; nombre: string; precioCentavos: number }) {
  return { id: s.id, nombre: s.nombre, precio: aMonto(s.precioCentavos), precioCentavos: s.precioCentavos };
}
