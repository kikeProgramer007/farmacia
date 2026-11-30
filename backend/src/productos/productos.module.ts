import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ProductosController } from './productos.controller.js';
import { ProductosService } from './productos.service.js';
import { ProductoImagenController } from './producto-imagen.controller.js';
import { MAXIMO_IMAGEN, ProductoImagenService } from './producto-imagen.service.js';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';
import { leerArchivo } from '../common/leer-archivo.js';

@Module({
  imports: [ConfiguracionModule],
  controllers: [ProductoImagenController, ProductosController],
  providers: [ProductosService, ProductoImagenService],
  exports: [ProductosService],
})
export class ProductosModule implements NestModule {
  // La foto se sube tal cual (sin multipart): solo esta ruta lee el cuerpo como binario.
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(leerArchivo(MAXIMO_IMAGEN)).forRoutes({ path: 'productos/:id/imagen', method: RequestMethod.PUT });
  }
}
