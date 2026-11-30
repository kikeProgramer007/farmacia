import { z } from 'zod';
import { montoSchema } from '../common/dinero.js';
import { listadoSchema } from '../common/paginacion.js';
import { listaDeSchema, listaIdsSchema } from '../common/listas.js';
import { formatoSchema } from '../exportacion/exportacion.types.js';

export const METODOS_GASTO = ['efectivo', 'qr'] as const;
export type MetodoGasto = (typeof METODOS_GASTO)[number];
export const NOMBRE_METODO: Record<MetodoGasto, string> = { efectivo: 'Efectivo (de la caja)', qr: 'QR' };

// POST /api/gastos
export const crearGastoSchema = z.object({
  categoriaId: z.coerce.number({ error: 'Elige la categoría' }).int().min(1, 'Elige la categoría'),
  descripcion: z.string({ error: 'Describe el gasto' }).trim().min(3, 'Describe el gasto (mínimo 3 caracteres)').max(200, 'Máximo 200 caracteres'),
  monto: montoSchema('Ingresa el monto').refine((c) => c > 0, 'El monto debe ser mayor a 0'),
  metodo: z.enum(METODOS_GASTO, { error: 'Elige cómo se pagó' }),
  comprobante: z.string().trim().max(40, 'Máximo 40 caracteres').optional().default(''),
});
export type CrearGastoDto = z.infer<typeof crearGastoSchema>;

// GET /api/gastos?estado&categoriaIds&metodos&usuarioIds&desde&hasta&q
export const listadoGastosSchema = listadoSchema.extend({
  estado: z.enum(['todos', 'validos', 'anulados'], { error: 'Estado no válido' }).optional().default('todos'),
  categoriaIds: listaIdsSchema('Categoría no válida'),
  metodos: listaDeSchema(METODOS_GASTO, 'Forma de pago no válida'),
  usuarioIds: listaIdsSchema('Usuario no válido'),
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
});
export type ListadoGastosQuery = z.infer<typeof listadoGastosSchema>;

export const exportarGastosSchema = listadoGastosSchema.extend({ formato: formatoSchema });
export type ExportarGastosQuery = z.infer<typeof exportarGastosSchema>;

export const MOTIVOS_ANULAR_GASTO = ['Registrado dos veces', 'Monto o categoría equivocada', 'El gasto no se realizó', 'Dinero devuelto', 'Otro'] as const;

export const anularGastoSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_GASTO, { error: 'Elige el motivo de la anulación' }),
  descripcion: z.string({ error: 'Describe qué pasó' }).trim().min(5, 'Describe qué pasó (mínimo 5 caracteres)').max(150, 'Máximo 150 caracteres'),
});
export type AnularGastoDto = z.infer<typeof anularGastoSchema>;

export const categoriaGastoSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(80, 'Máximo 80 caracteres'),
});
export type CategoriaGastoDto = z.infer<typeof categoriaGastoSchema>;
