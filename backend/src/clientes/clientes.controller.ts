import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { RequierePermiso } from '../auth/auth.decorators.js';
import { listadoSchema, type ListadoQuery } from '../common/paginacion.js';
import { ClientesService } from './clientes.service.js';
import { clienteSchema, type ClienteDto } from './clientes.schemas.js';

// /api/clientes   (permiso: clientes)
@ApiTags('clientes')
@ApiBearerAuth()
@RequierePermiso('clientes')
@Controller('clientes')
export class ClientesController {
  constructor(private readonly clientes: ClientesService) {}

  // GET /api/clientes?q=juan&pagina=1&porPagina=10
  @Get()
  listar(@Query({ schema: listadoSchema }) query: ListadoQuery) {
    return this.clientes.listar(query);
  }

  @Post()
  crear(@Body({ schema: clienteSchema }) dto: ClienteDto) {
    return this.clientes.crear(dto);
  }

  @Patch(':id')
  editar(@Param('id', ParseIntPipe) id: number, @Body({ schema: clienteSchema }) dto: ClienteDto) {
    return this.clientes.editar(id, dto);
  }

  @Delete(':id')
  desactivar(@Param('id', ParseIntPipe) id: number) {
    return this.clientes.desactivar(id);
  }
}
