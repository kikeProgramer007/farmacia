import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Publico } from '../auth/auth.decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

const INICIO = Date.now();

/**
 * GET /api/salud — para que el servicio de Windows, Nginx o un monitor
 * sepan si el sistema está vivo y la base responde. No requiere sesión
 * y no expone datos.
 */
@ApiTags('salud')
@Controller('salud')
export class SaludController {
  constructor(private readonly prisma: PrismaService) {}

  @Publico()
  @Get()
  async revisar() {
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({ estado: 'error', baseDeDatos: 'sin respuesta' });
    }
    return {
      estado: 'ok',
      baseDeDatos: 'ok',
      activoDesdeSegundos: Math.round((Date.now() - INICIO) / 1000),
    };
  }
}
