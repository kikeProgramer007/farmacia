import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { http, httpArchivo } from '@/shared/api/http';

export interface Arqueo {
  fecha: string;
  usuarioId: number | null;
  ventas: number;
  unidades: number;
  total: string;
  productos: string;
  servicios: string;
  descuentos: string;
  efectivo: string;
  qr: string;
  costo: string;
  gananciaProductos: string;
  ganancia: string;
  margen: number;
  lineasSinCosto: number;
  anuladas: { cantidad: number; total: string };
  compras: { cantidad: number; total: string };
  porServicio: { nombre: string; cantidad: number; total: string }[];
  porVendedor: { id: number; nombre: string; ventas: number; total: string; efectivo: string; qr: string }[];
}

const parametros = (fecha: string, usuarioId: number | null, contado?: string) =>
  new URLSearchParams({ fecha, ...(usuarioId ? { usuarioId: String(usuarioId) } : {}), ...(contado ? { contado } : {}) });

export const cajaApi = {
  arqueo: (fecha: string, usuarioId: number | null) => http<Arqueo>(`/caja/arqueo?${parametros(fecha, usuarioId)}`),
  arqueoPdf: (fecha: string, usuarioId: number | null, contado?: string) => httpArchivo(`/caja/arqueo/pdf?${parametros(fecha, usuarioId, contado)}`),
};

// Clave bajo ['ventas', ...]: se refresca sola cuando otra caja vende o anula (tiempo real).
export function useArqueo(fecha: string, usuarioId: number | null) {
  return useQuery({
    queryKey: ['ventas', 'arqueo', fecha, usuarioId],
    queryFn: () => cajaApi.arqueo(fecha, usuarioId),
    placeholderData: keepPreviousData,
  });
}
