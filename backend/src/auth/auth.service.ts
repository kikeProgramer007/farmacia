import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { verifyPassword } from '../common/password.js';
import type { JwtPayload, UsuarioSesion } from './auth.types.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(usuario: string, clave: string) {
    const encontrado = await this.prisma.usuario.findFirst({
      where: { usuario, activo: true },
    });
    // Mismo mensaje si no existe o si la clave falla: no revela qué usuarios existen.
    if (!encontrado || !(await verifyPassword(clave, encontrado.claveHash))) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    const payload: JwtPayload = { sub: encontrado.id };
    const token = await this.jwt.signAsync(payload);
    const sesion = await this.cargarSesion(encontrado.id);
    return { token, usuario: sesion };
  }

  async cargarSesion(id: number): Promise<UsuarioSesion | null> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { id, activo: true },
      include: { permisos: { include: { permiso: true } } },
    });
    if (!usuario) return null;
    return {
      id: usuario.id,
      nombre: usuario.nombre,
      usuario: usuario.usuario,
      esAdmin: usuario.esAdmin,
      permisos: usuario.permisos.map((p) => p.permiso.clave),
    };
  }
}
