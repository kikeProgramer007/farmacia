import { verify } from 'node:crypto';

/** Contenido del certificado de activación (mismo formato que el servicio de licencias). */
export interface ContenidoCertificado {
  v: 1;
  sistema: string;
  serial: string;
  empresa: string;
  equipo: string;
  emitido: string;
}

/** base64url(contenido) + "." + base64url(firma Ed25519). Devuelve el contenido si la firma es válida. */
export function verificarCertificado(certificado: string, clavePublica: string): ContenidoCertificado | null {
  const [datos, firma] = certificado.trim().split('.');
  if (!datos || !firma) return null;
  try {
    const bytes = Buffer.from(datos, 'base64url');
    if (!verify(null, bytes, clavePublica, Buffer.from(firma, 'base64url'))) return null;
    const c = JSON.parse(bytes.toString('utf8')) as ContenidoCertificado;
    return c && c.v === 1 && typeof c.equipo === 'string' && typeof c.sistema === 'string' ? c : null;
  } catch {
    return null;
  }
}
