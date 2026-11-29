import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ConfiguracionDto } from './configuracion.schemas.js';

const campos = { nombre: true, telefono: true, email: true, direccion: true, diasPorVencer: true } as const;

// La farmacia tiene un único registro de configuración.
@Injectable()
export class ConfiguracionService {
  constructor(private readonly prisma: PrismaService) {}

  async obtener() {
    const config = await this.prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' }, select: campos });
    return config ?? { nombre: 'Mi Farmacia', telefono: '', email: '', direccion: '', diasPorVencer: 60 };
  }

  /** Días de anticipación para avisar que un lote vence. */
  async diasPorVencer(): Promise<number> {
    return (await this.obtener()).diasPorVencer;
  }

  async guardar(dto: ConfiguracionDto) {
    const actual = await this.prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' } });
    return actual
      ? this.prisma.configuracion.update({ where: { id: actual.id }, data: dto, select: campos })
      : this.prisma.configuracion.create({ data: dto, select: campos });
  }
}
