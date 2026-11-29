import { http } from '@/shared/api/http';

export interface Configuracion {
  nombre: string;
  telefono: string;
  email: string;
  direccion: string;
  /** Días de anticipación para avisar que un lote vence. */
  diasPorVencer: number;
}

export const configuracionApi = {
  obtener: () => http<Configuracion>('/configuracion'),
  guardar: (datos: Configuracion) => http<Configuracion>('/configuracion', { method: 'PUT', body: datos }),
};
