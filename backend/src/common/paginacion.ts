import { z } from 'zod';

// Parámetros de listado: ?q=texto&pagina=1&porPagina=10
export const listadoSchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  pagina: z.coerce.number({ error: 'Página no válida' }).int('Página no válida').min(1, 'La página empieza en 1').optional().default(1),
  porPagina: z.coerce
    .number({ error: 'Cantidad por página no válida' })
    .int('Cantidad por página no válida')
    .min(1, 'Mínimo 1 por página')
    .max(100, 'Máximo 100 por página').optional().default(10),
});
export type ListadoQuery = z.infer<typeof listadoSchema>;

export function paginar<T>(datos: T[], total: number, query: ListadoQuery) {
  return {
    datos,
    total,
    pagina: query.pagina,
    porPagina: query.porPagina,
    paginas: Math.max(1, Math.ceil(total / query.porPagina)),
  };
}
