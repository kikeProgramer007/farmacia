import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogosModule } from './catalogos/catalogos.module.js';
import { ProductosModule } from './productos/productos.module.js';
import { ClientesModule } from './clientes/clientes.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';
import { EventosModule } from './eventos/eventos.module.js';
import { VentasModule } from './ventas/ventas.module.js';
import { ConfiguracionModule } from './configuracion/configuracion.module.js';
import { ReportesModule } from './reportes/reportes.module.js';
import { SaludModule } from './salud/salud.module.js';
import { ExportacionModule } from './exportacion/exportacion.module.js';
import { TableroModule } from './tablero/tablero.module.js';
import { GastosModule } from './gastos/gastos.module.js';
import { IngresosModule } from './ingresos/ingresos.module.js';
import { ComprasModule } from './compras/compras.module.js';
import { ServiciosModule } from './servicios/servicios.module.js';
import { ProveedoresModule } from './proveedores/proveedores.module.js';
import { CajaModule } from './caja/caja.module.js';
import { RespaldosModule } from './respaldos/respaldos.module.js';
import { SonidosModule } from './sonidos/sonidos.module.js';
import { NotificacionesModule } from './notificaciones/notificaciones.module.js';
import { AccesoModule } from './acceso/acceso.module.js';
import { LicenciaModule } from './licencia/licencia.module.js';
import { ActualizacionesModule } from './actualizaciones/actualizaciones.module.js';
import { ErroresFilter } from './common/errores.filter.js';

@Module({
  imports: [
    ExportacionModule,
    TableroModule,
    GastosModule,
    IngresosModule,
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    CatalogosModule,
    ProductosModule,
    ClientesModule,
    UsuariosModule,
    EventosModule,
    VentasModule,
    ConfiguracionModule,
    ReportesModule,
    SaludModule,
    ComprasModule,
    ServiciosModule,
    ProveedoresModule,
    CajaModule,
    RespaldosModule,
    SonidosModule,
    NotificacionesModule,
    AccesoModule,
    // Después de AuthModule: su guard global corre después del de la sesión.
    LicenciaModule,
    ActualizacionesModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ErroresFilter }],
})
export class AppModule {}
