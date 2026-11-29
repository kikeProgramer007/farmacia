// Cliente HTTP único para hablar con el backend (/api).
// - Agrega el token de sesión a cada petición.
// - Convierte los errores del backend en ApiError con mensajes listos para mostrar.
// - Si la sesión expira (401), avisa a la app para volver al login.

import { tokenStorage } from './tokenStorage';

export interface ErrorDeCampo {
  campo: string;
  mensaje: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errores: ErrorDeCampo[];
  /** Código de negocio que manda el backend en algunos errores (ej: "PRECIO_CAMBIO"). */
  readonly codigo?: string;

  constructor(status: number, message: string, errores: ErrorDeCampo[] = [], codigo?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errores = errores;
    this.codigo = codigo;
  }
}

export const SESION_EXPIRADA = 'auth:sesion-expirada';

type Query = Record<string, string | number | boolean | null | undefined>;

interface Opciones {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
}

const BASE_URL = '/api';

export async function http<T>(ruta: string, opciones: Opciones = {}): Promise<T> {
  const { method = 'GET', body, query, signal } = opciones;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = tokenStorage.leer();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let respuesta: Response;
  try {
    respuesta = await fetch(BASE_URL + ruta + aQueryString(query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
  }

  const datos = await leerJson(respuesta);
  if (respuesta.ok) return datos as T;

  if (respuesta.status === 401 && token) {
    tokenStorage.borrar();
    window.dispatchEvent(new Event(SESION_EXPIRADA));
  }
  throw new ApiError(
    respuesta.status,
    extraerMensaje(datos) ?? 'Ocurrió un error inesperado',
    extraerErrores(datos),
    datos && typeof datos === 'object' && 'codigo' in datos ? String((datos as { codigo: unknown }).codigo) : undefined,
  );
}

function aQueryString(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(query)) {
    if (valor !== undefined && valor !== null && valor !== '') params.set(clave, String(valor));
  }
  const texto = params.toString();
  return texto ? `?${texto}` : '';
}

async function leerJson(respuesta: Response): Promise<unknown> {
  const texto = await respuesta.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function extraerMensaje(datos: unknown): string | undefined {
  if (datos && typeof datos === 'object' && 'message' in datos) {
    const { message } = datos as { message: unknown };
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join('. ');
  }
  return undefined;
}

function extraerErrores(datos: unknown): ErrorDeCampo[] {
  if (datos && typeof datos === 'object' && 'errores' in datos) {
    const { errores } = datos as { errores: unknown };
    if (Array.isArray(errores)) return errores as ErrorDeCampo[];
  }
  return [];
}

/** Descarga un archivo protegido (ej: ticket PDF) con el token de sesión. */
export async function httpArchivo(ruta: string): Promise<Blob> {
  const token = tokenStorage.leer();
  const respuesta = await fetch(BASE_URL + ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!respuesta.ok) {
    const datos = await leerJson(respuesta);
    throw new ApiError(respuesta.status, extraerMensaje(datos) ?? 'No se pudo descargar el archivo');
  }
  return respuesta.blob();
}
