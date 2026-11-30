import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportacionService } from '../exportacion/exportacion.service.js';
import { RequierePermiso, UsuarioActual } from '../auth/auth.decorators.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { ProductosService } from './productos.service.js';
import {
  ajusteSchema,
  crearProductoSchema,
  exportarProductosSchema,
  listadoProductosSchema,
  productoSchema,
  type AjusteDto,
  type CrearProductoDto,
  type ExportarProductosQuery,
  type ListadoProductosQuery,
  type ProductoDto,
} from './productos.schemas.js';

// /api/productos   (permiso: productos)
@RequierePermiso('productos')
@ApiTags('productos')
@ApiBearerAuth()
@Controller('productos')
export class ProductosController {
  constructor(
    private readonly productos: ProductosService,
    private readonly exportacion: ExportacionService,
  ) {}

  // GET /api/productos?q=paracetamol&pagina=1&porPagina=10&alerta=stock_bajo
  @Get()
  listar(@Query({ schema: listadoProductosSchema }) query: ListadoProductosQuery) {
    return this.productos.listar(query);
  }

  // GET /api/productos/exportar?formato=pdf|excel&stock&vencimiento&tipoId&presentacionId&laboratorioId&q
  @Get('exportar')
  async exportar(@Query({ schema: exportarProductosSchema }) query: ExportarProductosQuery, @UsuarioActual() usuario: UsuarioSesion, @Res() res: Response) {
    await this.exportacion.enviar(res, query.formato, await this.productos.exportar(query), usuario);
  }

  // GET /api/productos/resumen  (va antes de :id para que "resumen" no se tome como id)
  @Get('resumen')
  resumen() {
    return this.productos.resumen();
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.productos.obtener(id);
  }

  // POST /api/productos  (stockInicial opcional: crea el primer lote)
  @Post()
  crear(@Body({ schema: crearProductoSchema }) dto: CrearProductoDto) {
    return this.productos.crear(dto);
  }

  // GET /api/productos/:id/lotes  -> lotes con stock, el que vence primero arriba
  @Get(':id/lotes')
  lotes(@Param('id', ParseIntPipe) id: number) {
    return this.productos.lotes(id);
  }

  // POST /api/productos/:id/lotes/:loteId/ajustes  { "cantidad": -2, "motivo": "Rotura" }
  @Post(':id/lotes/:loteId/ajustes')
  ajustar(
    @Param('id', ParseIntPipe) id: number,
    @Param('loteId', ParseIntPipe) loteId: number,
    @Body({ schema: ajusteSchema }) dto: AjusteDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.productos.ajustar(id, loteId, dto, usuario);
  }

  @Patch(':id')
  editar(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: productoSchema }) dto: ProductoDto,
  ) {
    return this.productos.editar(id, dto);
  }

  @Delete(':id')
  desactivar(@Param('id', ParseIntPipe) id: number) {
    return this.productos.desactivar(id);
  }
}
