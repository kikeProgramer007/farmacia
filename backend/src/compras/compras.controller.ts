import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { RequierePermiso, UsuarioActual } from '../auth/auth.decorators.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { ComprasService } from './compras.service.js';
import {
  anularCompraSchema,
  buscarSchema,
  crearCompraSchema,
  listadoComprasSchema,
  type AnularCompraDto,
  type BuscarQuery,
  type CrearCompraDto,
  type ListadoComprasQuery,
} from './compras.schemas.js';

// /api/compras  (permiso: compras; anular: solo administrador)
@ApiTags('compras')
@ApiBearerAuth()
@RequierePermiso('compras')
@Controller('compras')
export class ComprasController {
  constructor(private readonly compras: ComprasService) {}

  // GET /api/compras/productos?q=paracetamol
  @Get('productos')
  buscarProductos(@Query({ schema: buscarSchema }) query: BuscarQuery) {
    return this.compras.buscarProductos(query);
  }

  @Get()
  listar(@Query({ schema: listadoComprasSchema }) query: ListadoComprasQuery) {
    return this.compras.listar(query);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.compras.obtener(id);
  }

  @Post()
  registrar(@Body({ schema: crearCompraSchema }) dto: CrearCompraDto, @UsuarioActual() usuario: UsuarioSesion) {
    return this.compras.registrar(dto, usuario);
  }

  @Post(':id/anular')
  @HttpCode(200)
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: anularCompraSchema }) dto: AnularCompraDto,
    @UsuarioActual() usuario: UsuarioSesion,
  ) {
    return this.compras.anular(id, dto, usuario);
  }
}
