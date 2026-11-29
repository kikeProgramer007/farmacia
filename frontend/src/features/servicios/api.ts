import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export interface Servicio {
  id: number;
  nombre: string;
  precio: string;
  precioCentavos: number;
}

export interface ServicioPayload {
  nombre: string;
  precio: string;
}

export const serviciosKeys = { todos: ['servicios'] as const };

/** Lista de servicios activos (la usa la caja). */
export function useServicios() {
  return useQuery({ queryKey: serviciosKeys.todos, queryFn: () => http<Servicio[]>('/servicios'), staleTime: 60_000 });
}
