import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/shared/api/http';

// Muestra los errores del backend debajo de cada campo del formulario.
// Devuelve el mensaje general para los errores que no son de un campo.
export function aplicarErroresDelServidor<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  campos: readonly Path<T>[],
): string {
  if (!(error instanceof ApiError)) return 'Ocurrió un error inesperado';
  let mostrados = 0;
  for (const { campo, mensaje } of error.errores) {
    if ((campos as readonly string[]).includes(campo)) {
      setError(campo as Path<T>, { type: 'server', message: mensaje });
      mostrados++;
    }
  }
  return mostrados > 0 ? 'Revisa los campos marcados' : error.message;
}

export function mensajeDeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}
