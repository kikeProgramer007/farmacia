import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productosApi } from './api';
import type { ParametrosProductos, ProductoPayload } from './types';

export const productosKeys = {
  todos: ['productos'] as const,
  listado: (params: ParametrosProductos) => ['productos', 'listado', params] as const,
  resumen: ['productos', 'resumen'] as const,
  lotes: (id: number) => ['productos', 'lotes', id] as const,
};

export function useProductos(params: ParametrosProductos) {
  return useQuery({
    queryKey: productosKeys.listado(params),
    queryFn: ({ signal }) => productosApi.listar(params, signal),
    placeholderData: keepPreviousData, // mantiene la tabla mientras carga la página siguiente
  });
}

// Contadores de los indicadores (total, agotados, stock bajo, por vencer, vencidos).
export function useResumenProductos(habilitado = true) {
  return useQuery({ queryKey: productosKeys.resumen, queryFn: productosApi.resumen, enabled: habilitado });
}

export function useLotes(id: number) {
  return useQuery({ queryKey: productosKeys.lotes(id), queryFn: () => productosApi.lotes(id) });
}

// Guardar, desactivar y ajustar refrescan todo lo de productos (listado, indicadores, lotes).
export function useGuardarProducto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number | null; datos: ProductoPayload }) =>
      id === null ? productosApi.crear(datos) : productosApi.editar(id, datos),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.todos }),
  });
}

export function useDesactivarProducto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => productosApi.desactivar(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.todos }),
  });
}

export function useAjustarLote(productoId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ loteId, cantidad, motivo }: { loteId: number; cantidad: number; motivo: string }) =>
      productosApi.ajustar(productoId, loteId, cantidad, motivo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productosKeys.todos }),
  });
}
