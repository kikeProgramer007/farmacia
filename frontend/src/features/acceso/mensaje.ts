import type { EnlaceAcceso } from './api';

const CLAVE_NUMERO = 'farmacia.compartir.numero';
export const PREFIJO_PAIS = '591';

/** Mensaje que se copia o se envía por WhatsApp. */
export function armarMensaje(e: EnlaceAcceso): string {
  const lineas = [`*${e.farmacia}* - Acceso al sistema`, '', 'Entra desde una PC conectada a la misma red de la farmacia:', e.url];
  if (e.descarga) {
    lineas.push('', 'Para tener el acceso directo en tu PC (recomendado), descarga e instala:', e.descarga);
  }
  if (!e.publico) lineas.push('', 'Si la dirección deja de funcionar, pide el enlace otra vez.');
  return lineas.join('\n');
}

/**
 * Deja solo los dígitos y agrega el código de Bolivia si se escribió un celular de 8 dígitos.
 * Vacío = WhatsApp deja elegir el contacto.
 */
export function normalizarNumero(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  return digitos.length === 8 ? PREFIJO_PAIS + digitos : digitos;
}

export function enlaceWhatsApp(numero: string, mensaje: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

export const ultimoNumero = {
  leer(): string {
    try {
      return localStorage.getItem(CLAVE_NUMERO) ?? '';
    } catch {
      return '';
    }
  },
  guardar(numero: string) {
    try {
      localStorage.setItem(CLAVE_NUMERO, numero);
    } catch {
      /* sin almacenamiento: no se recuerda */
    }
  },
};
