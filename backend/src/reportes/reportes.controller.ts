import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequierePermiso, UsuarioActual } from '../auth/auth.decorators.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { ReportesService } from './reportes.service.js';
import { ReportesPdfService } from './reportes-pdf.service.js';
import { ReportesExcelService } from './reportes-excel.service.js';
import { anioSchema, periodoSchema, rotacionSchema, type AnioQuery, type PeriodoQuery, type RotacionQuery } from './reportes.schemas.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// /api/reportes   (permiso: ventas — "Historial de ventas y reportes")
@ApiTags('reportes')
@ApiBearerAuth()
@RequierePermiso('ventas')
@Controller('reportes')
export class ReportesController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly pdf: ReportesPdfService,
    private readonly excel: ReportesExcelService,
  ) {}

  // GET /api/reportes/ventas?desde=2026-11-01&hasta=2026-11-30
  @Get('ventas')
  ventas(@Query({ schema: periodoSchema }) periodo: PeriodoQuery) {
    return this.reportes.ventas(periodo);
  }

  // GET /api/reportes/ventas/pdf?desde=2026-11-01&hasta=2026-11-30 -> PDF tamaño carta
  @ApiProduces('application/pdf')
  @Get('ventas/pdf')
  async ventasPdf(@Query({ schema: periodoSchema }) periodo: PeriodoQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.ventas(periodo, usuario.nombre), `reporte-ventas_${periodo.desde}_a_${periodo.hasta}.pdf`);
  }

  // GET /api/reportes/horas?desde&hasta -> hora pico
  @Get('horas')
  horas(@Query({ schema: periodoSchema }) periodo: PeriodoQuery) {
    return this.reportes.horas(periodo);
  }

  // GET /api/reportes/rotacion?desde&hasta&objetivo=30 -> mayor rotación y compra sugerida
  @Get('rotacion')
  rotacion(@Query({ schema: rotacionSchema }) query: RotacionQuery) {
    return this.reportes.rotacion(query);
  }

  @ApiProduces(XLSX)
  @Get('rotacion/excel')
  async rotacionExcel(@Query({ schema: rotacionSchema }) query: RotacionQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarExcel(res, await this.excel.rotacion(query, usuario), `rotacion_${query.desde}_a_${query.hasta}.xlsx`);
  }

  // GET /api/reportes/mensual?anio=2026 -> ventas por mes (la ganancia solo con permiso "arqueo")
  @Get('mensual')
  mensual(@Query({ schema: anioSchema }) query: AnioQuery, @UsuarioActual() usuario: UsuarioSesion) {
    return this.reportes.mensual(query, veGanancia(usuario));
  }

  @ApiProduces('application/pdf')
  @Get('mensual/pdf')
  async mensualPdf(@Query({ schema: anioSchema }) query: AnioQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.mensual(query, veGanancia(usuario), usuario.nombre), `ventas-por-mes_${query.anio}.pdf`);
  }

  // GET /api/reportes/vencimientos/excel -> .xlsx con vencidos en rojo y por vencer en naranja
  @ApiProduces(XLSX)
  @Get('vencimientos/excel')
  async vencimientosExcel(@UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarExcel(res, await this.excel.vencimientos(usuario), `vencimientos_${new Date().toLocaleDateString('en-CA')}.xlsx`);
  }

  // GET /api/reportes/inventario
  @Get('inventario')
  inventario() {
    return this.reportes.inventario();
  }

  // GET /api/reportes/vencimientos -> lotes vencidos y por vencer (días de Configuración)
  @Get('vencimientos')
  vencimientos() {
    return this.reportes.vencimientos();
  }

  // GET /api/reportes/vencimientos/pdf
  @ApiProduces('application/pdf')
  @Get('vencimientos/pdf')
  async vencimientosPdf(@UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.vencimientos(usuario.nombre), `vencimientos_${new Date().toLocaleDateString('en-CA')}.pdf`);
  }

  // GET /api/reportes/faltantes -> agotados y con stock bajo
  @Get('faltantes')
  faltantes() {
    return this.reportes.faltantes();
  }

  // GET /api/reportes/inventario/pdf -> PDF tamaño carta
  @ApiProduces('application/pdf')
  @Get('inventario/pdf')
  async inventarioPdf(@UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    enviarPdf(res, await this.pdf.inventario(usuario.nombre), `reporte-inventario_${new Date().toLocaleDateString('en-CA')}.pdf`);
  }
}

function enviarPdf(res: Response, pdf: Buffer, nombre: string) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="${nombre}"`,
    'Cache-Control': 'no-store',
  });
  res.send(pdf);
}


function enviarExcel(res: Response, archivo: Buffer, nombre: string) {
  res.set({ 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store' });
  res.send(archivo);
}

/** La ganancia la ven el administrador y quien tenga el permiso de arqueo. */
function veGanancia(usuario: UsuarioSesion) {
  return usuario.esAdmin || usuario.permisos.includes('arqueo');
}
