import { z } from 'zod';

export const periodoSchema = z
  .object({
    desde: z.iso.date('Fecha "desde" no válida'),
    hasta: z.iso.date('Fecha "hasta" no válida'),
  })
  .refine((p) => p.desde <= p.hasta, { path: ['hasta'], message: '"Hasta" debe ser igual o posterior a "desde"' })
  .refine((p) => diasEntre(p.desde, p.hasta) <= 366, { path: ['hasta'], message: 'El período máximo es de un año' });
export type PeriodoQuery = z.infer<typeof periodoSchema>;

function diasEntre(desde: string, hasta: string) {
  return (Date.parse(hasta) - Date.parse(desde)) / 86_400_000;
}

export const rotacionSchema = z
  .object({
    desde: z.iso.date('Fecha "desde" no válida'),
    hasta: z.iso.date('Fecha "hasta" no válida'),
    // Para cuántos días de venta se sugiere comprar (por defecto 30)
    objetivo: z.coerce.number().int().min(1).max(365).optional().default(30),
  })
  .refine((p) => p.desde <= p.hasta, { path: ['hasta'], message: '"Hasta" debe ser igual o posterior a "desde"' })
  .refine((p) => diasEntre(p.desde, p.hasta) <= 366, { path: ['hasta'], message: 'El período máximo es de un año' });
export type RotacionQuery = z.infer<typeof rotacionSchema>;

export const anioSchema = z.object({
  anio: z.coerce.number({ error: 'Año no válido' }).int().min(2000, 'Año no válido').max(2100, 'Año no válido'),
});
export type AnioQuery = z.infer<typeof anioSchema>;
