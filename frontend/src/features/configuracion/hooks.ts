import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { configuracionApi, type Configuracion } from './api';

export const configuracionKey = ['configuracion'] as const;

/** Datos de la farmacia (nombre en la barra superior, ticket). Cambian muy poco. */
export function useConfiguracion(habilitado = true) {
  return useQuery({ queryKey: configuracionKey, queryFn: configuracionApi.obtener, staleTime: 10 * 60_000, enabled: habilitado });
}

export function useGuardarConfiguracion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: Configuracion) => configuracionApi.guardar(datos),
    onSuccess: (guardada) => {
      queryClient.setQueryData(configuracionKey, guardada);
      // Los días de aviso cambian las alertas de vencimiento.
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      void queryClient.invalidateQueries({ queryKey: ['ventas', 'buscar'] });
    },
  });
}
