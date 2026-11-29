import { Module } from '@nestjs/common';
import { CajaController } from './caja.controller.js';
import { CajaService } from './caja.service.js';
import { CajaPdfService } from './caja-pdf.service.js';
import { TurnosService } from './turnos.service.js';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';

@Module({ imports: [ConfiguracionModule], controllers: [CajaController], providers: [CajaService, CajaPdfService, TurnosService] })
export class CajaModule {}
