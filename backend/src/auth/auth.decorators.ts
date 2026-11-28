import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UsuarioSesion } from './auth.types.js';

export const ES_PUBLICO = 'esPublico';
export const PERMISO_REQUERIDO = 'permisoRequerido';

/** La ruta no necesita sesión (ej: login). */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/** La ruta exige un permiso, ej: @RequierePermiso('productos'). El admin siempre pasa. */
export const RequierePermiso = (clave: string) => SetMetadata(PERMISO_REQUERIDO, clave);

/** Inyecta el usuario de la sesión en el controlador. */
export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioSesion =>
    ctx.switchToHttp().getRequest().user,
);
