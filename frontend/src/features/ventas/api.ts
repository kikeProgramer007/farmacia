import { http, httpArchivo } from '@/shared/api/http';
import type { Paginado, ParametrosListado } from '@/shared/api/types';
import type { ClienteVenta, EstadoVenta, ProductoVenta, VentaPayload, VentaRegistrada, VentaResumen } from './types';

export interface ParametrosVentas extends ParametrosListado {
  desde?: string;
  hasta?: string;
  estado?: EstadoVenta;
}

export const ventasApi = {
  buscarProductos: (q: string, signal?: AbortSignal) => http<ProductoVenta[]>('/ventas/productos', { query: { q }, signal }),
  buscarClientes: (q: string, signal?: AbortSignal) => http<ClienteVenta[]>('/ventas/clientes', { query: { q }, signal }),
  crearCliente: (datos: { nombre: string; telefono: string }) => http<ClienteVenta>('/ventas/clientes', { method: 'POST', body: datos }),
  registrar: (datos: VentaPayload) => http<VentaRegistrada>('/ventas', { method: 'POST', body: datos }),
  listar: (params: ParametrosVentas, signal?: AbortSignal) =>
    http<Paginado<VentaResumen> & { totalVendido: string; ventasValidas: number }>('/ventas', { query: { ...params }, signal }),
  obtener: (id: number) => http<VentaRegistrada>(`/ventas/${id}`),
  mias: () => http<VentaResumen[]>('/ventas/mias'),
  ticket: (id: number) => httpArchivo(`/ventas/${id}/ticket`),
  anular: ({ id, ...body }: AnularVenta) => http<VentaRegistrada>(`/ventas/${id}/anular`, { method: 'POST', body }),
};

export interface AnularVenta {
  id: number;
  tipo: string;
  descripcion: string;
  devolverStock: boolean;
}
