import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';

// Traduce los errores de base de datos más comunes a mensajes claros.
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const respuestas: Record<string, [number, string]> = {
      P2002: [HttpStatus.CONFLICT, 'Ya existe un registro con ese valor'],
      P2003: [HttpStatus.CONFLICT, 'El registro está relacionado con otros datos'],
      P2025: [HttpStatus.NOT_FOUND, 'Registro no encontrado'],
    };
    const [statusCode, message] = respuestas[error.code] ?? [
      HttpStatus.INTERNAL_SERVER_ERROR,
      'Error en la base de datos',
    ];
    response.status(statusCode).json({ statusCode, message });
  }
}
