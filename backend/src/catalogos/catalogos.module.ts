import { Module } from '@nestjs/common';
import { TiposController } from './tipos.controller.js';
import { PresentacionesController } from './presentaciones.controller.js';
import { LaboratoriosController } from './laboratorios.controller.js';

@Module({
  controllers: [TiposController, PresentacionesController, LaboratoriosController],
})
export class CatalogosModule {}
