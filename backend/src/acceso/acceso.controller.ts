import { Controller, Get, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequierePermiso } from '../auth/auth.decorators.js';
import { AccesoService } from './acceso.service.js';

// /api/acceso — "Compartir acceso": dirección para entrar desde otras PCs de la red.
@ApiTags('acceso')
@ApiBearerAuth()
@Controller('acceso')
export class AccesoController {
  constructor(private readonly acceso: AccesoService) {}

  // GET /api/acceso/enlace -> { url, alternativas, nombrePc, descarga, ... }
  @RequierePermiso('configuracion')
  @Get('enlace')
  enlace(@Req() req: Request) {
    return this.acceso.enlace(req);
  }
}
