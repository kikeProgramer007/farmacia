import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Put } from '@nestjs/common';
import { RequierePermiso } from '../auth/auth.decorators.js';
import { ConfiguracionService } from './configuracion.service.js';
import { configuracionSchema, type ConfiguracionDto } from './configuracion.schemas.js';

// /api/configuracion
// Leer: cualquier usuario con sesión (el nombre de la farmacia se muestra en el sistema).
// Guardar: permiso "configuracion".
@ApiTags('configuracion')
@ApiBearerAuth()
@Controller('configuracion')
export class ConfiguracionController {
  constructor(private readonly configuracion: ConfiguracionService) {}

  @Get()
  obtener() {
    return this.configuracion.obtener();
  }

  @RequierePermiso('configuracion')
  @Put()
  guardar(@Body({ schema: configuracionSchema }) dto: ConfiguracionDto) {
    return this.configuracion.guardar(dto);
  }
}
