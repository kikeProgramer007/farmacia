import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from './auth.service.js';
import { Publico, UsuarioActual } from './auth.decorators.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { UsuarioSesion } from './auth.types.js';

const loginSchema = z.object({
  usuario: z.string({ error: 'Ingresa tu usuario' }).trim().min(1, 'Ingresa tu usuario').max(50),
  clave: z.string({ error: 'Ingresa tu contraseña' }).min(1, 'Ingresa tu contraseña').max(200),
});
type LoginDto = z.infer<typeof loginSchema>;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // POST /api/auth/login  { "usuario": "admin", "clave": "..." }
  @Publico()
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodValidationPipe(loginSchema)) body: LoginDto) {
    return this.auth.login(body.usuario, body.clave);
  }

  // GET /api/auth/me  (con header Authorization: Bearer <token>)
  @Get('me')
  me(@UsuarioActual() usuario: UsuarioSesion) {
    return usuario;
  }
}
