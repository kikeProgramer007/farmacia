import { Module } from '@nestjs/common';
import { ReportesController } from './reportes.controller.js';
import { ReportesService } from './reportes.service.js';
import { ReportesPdfService } from './reportes-pdf.service.js';
import { ReportesExcelService } from './reportes-excel.service.js';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';

@Module({
  imports: [ConfiguracionModule],
  controllers: [ReportesController],
  providers: [ReportesService, ReportesPdfService, ReportesExcelService],
})
export class ReportesModule {}
