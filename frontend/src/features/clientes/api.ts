import { http } from '@/shared/api/http';
import type { Paginado, ParametrosListado } from '@/shared/api/types';
import type { Cliente, ClientePayload } from './types';

export const clientesApi = {
  listar: (params: ParametrosListado, signal?: AbortSignal) =>
    http<Paginado<Cliente>>('/clientes', { query: { ...params }, signal }),
  crear: (datos: ClientePayload) => http<Cliente>('/clientes', { method: 'POST', body: datos }),
  editar: (id: number, datos: ClientePayload) => http<Cliente>(`/clientes/${id}`, { method: 'PATCH', body: datos }),
  desactivar: (id: number) => http<{ ok: boolean }>(`/clientes/${id}`, { method: 'DELETE' }),
};
