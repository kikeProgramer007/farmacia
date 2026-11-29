import { Module } from '@nestjs/common';
import { ProductosController } from './productos.controller.js';
import { ProductosService } from './productos.service.js';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';

@Module({
  imports: [ConfiguracionModule],
  controllers: [ProductosController],
  providers: [ProductosService],
  exports: [ProductosService],
})
export class ProductosModule {}
