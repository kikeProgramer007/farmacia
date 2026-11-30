import { http } from '@/shared/api/http';
import type { Paginado } from '@/shared/api/types';
import type { Lote, ParametrosProductos, Producto, ProductoPayload, ResumenProductos } from './types';

export const productosApi = {
  listar: (params: ParametrosProductos, signal?: AbortSignal) =>
    http<Paginado<Producto>>('/productos', { query: { ...params }, signal }),
  resumen: () => http<ResumenProductos>('/productos/resumen'),
  crear: (datos: ProductoPayload) => http<Producto>('/productos', { method: 'POST', body: datos }),
  editar: (id: number, datos: ProductoPayload) => http<Producto>(`/productos/${id}`, { method: 'PATCH', body: datos }),
  subirImagen: (id: number, archivo: Blob) => http<{ imagen: string | null }>(`/productos/${id}/imagen`, { method: 'PUT', archivo }),
  quitarImagen: (id: number) => http<{ imagen: null }>(`/productos/${id}/imagen`, { method: 'DELETE' }),
  desactivar: (id: number) => http<{ ok: boolean }>(`/productos/${id}`, { method: 'DELETE' }),
  lotes: (id: number) => http<Lote[]>(`/productos/${id}/lotes`),
  ajustar: (id: number, loteId: number, cantidad: number, motivo: string) =>
    http<Lote[]>(`/productos/${id}/lotes/${loteId}/ajustes`, { method: 'POST', body: { cantidad, motivo } }),
};
