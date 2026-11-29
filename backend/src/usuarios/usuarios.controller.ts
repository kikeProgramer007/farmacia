import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { RequierePermiso, UsuarioActual } from '../auth/auth.decorators.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { listadoSchema, type ListadoQuery } from '../common/paginacion.js';
import { UsuariosService } from './usuarios.service.js';
import {
  crearUsuarioSchema,
  editarUsuarioSchema,
  restablecerClaveSchema,
  type CrearUsuarioDto,
  type EditarUsuarioDto,
  type RestablecerClaveDto,
} from './usuarios.schemas.js';

// /api/usuarios   (permiso: usuarios)
@ApiTags('usuarios')
@ApiBearerAuth()
@RequierePermiso('usuarios')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  listar(@Query({ schema: listadoSchema }) query: ListadoQuery) {
    return this.usuarios.listar(query);
  }

  // Lista de permisos disponibles para asignar (checkboxes del formulario).
  @Get('permisos')
  permisos() {
    return this.usuarios.listarPermisos();
  }

  @Post()
  crear(@Body({ schema: crearUsuarioSchema }) dto: CrearUsuarioDto) {
    return this.usuarios.crear(dto);
  }

  @Patch(':id')
  editar(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: editarUsuarioSchema }) dto: EditarUsuarioDto,
    @UsuarioActual() actual: UsuarioSesion,
  ) {
    return this.usuarios.editar(id, dto, actual.id);
  }

  // El administrador asigna una contraseña nueva (ej: el usuario la olvidó).
  @Patch(':id/clave')
  restablecerClave(@Param('id', ParseIntPipe) id: number, @Body({ schema: restablecerClaveSchema }) dto: RestablecerClaveDto) {
    return this.usuarios.restablecerClave(id, dto.clave);
  }

  @Delete(':id')
  desactivar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioSesion) {
    return this.usuarios.desactivar(id, actual.id);
  }
}
