import { z } from 'zod';
import { montoSchema } from '../common/dinero.js';
import { listadoSchema } from '../common/paginacion.js';
import { formatoSchema } from '../exportacion/exportacion.types.js';
import { listaIdsSchema } from '../common/listas.js';

const idRef = (mensaje: string) => z.coerce.number({ error: mensaje }).int().min(1, mensaje);

const cantidad = (mensaje = 'Ingresa la cantidad') =>
  z.coerce.number({ error: mensaje }).int('La cantidad debe ser un número entero');

/** Datos de un lote al ingresar mercadería (stock inicial o compra). */
export const nuevoLoteSchema = z.object({
  // En ENVASES (cajas): se multiplica por las unidades del envase
  cantidad: cantidad().min(1, 'La cantidad mínima es 1').max(1_000_000, 'Cantidad demasiado grande'),
  // "aaaa-mm-dd" o null si no controla vencimiento
  vencimiento: z.iso.date('Fecha de vencimiento no válida').nullable().optional().default(null),
  // Costo por ENVASE (puede ser 0 si no se conoce)
  costo: montoSchema('Ingresa un costo válido').optional().default(0),
  numero: z.string().trim().max(50, 'Máximo 50 caracteres').optional().default(''),
});
export type NuevoLoteDto = z.infer<typeof nuevoLoteSchema>;

const productoBase = z.object({
  codigo: z.string({ error: 'Ingresa el código' }).trim().min(1, 'Ingresa el código').max(50),
  descripcion: z
    .string({ error: 'Ingresa el nombre del producto' })
    .trim()
    .min(1, 'Ingresa el nombre del producto')
    .max(200),
  precio: montoSchema('Ingresa un precio válido (máximo 2 decimales)').refine((c) => c > 0, {
    message: 'El precio debe ser mayor a 0',
  }),
  stockMinimo: cantidad('Ingresa el stock mínimo').min(0, 'No puede ser negativo').max(100_000).optional().default(10),
  // Venta fraccionada: unidades que trae el envase (1 = no se fracciona)
  unidadesPorEnvase: cantidad('Ingresa las unidades del envase').min(1, 'Mínimo 1').max(10_000).optional().default(1),
  // Precio de una unidad suelta (null = no se vende suelto)
  precioUnidad: montoSchema('Precio por unidad no válido')
    .refine((c) => c > 0, 'El precio por unidad debe ser mayor a 0')
    .nullable()
    .optional()
    .default(null),
  tipoId: idRef('Selecciona el tipo'),
  presentacionId: idRef('Selecciona la presentación'),
  laboratorioId: idRef('Selecciona el laboratorio'),
});
export const productoSchema = productoBase.refine(validarFraccion, {
  path: ['precioUnidad'],
  message: 'Para vender suelto, indica cuántas unidades trae el envase (más de 1)',
});
export type ProductoDto = z.infer<typeof productoSchema>;

/** El precio por unidad solo tiene sentido si el envase trae más de una unidad. */
export function validarFraccion(dto: { unidadesPorEnvase: number; precioUnidad: number | null }) {
  return dto.precioUnidad === null || dto.unidadesPorEnvase > 1;
}

// Al crear se puede cargar el stock inicial como primer lote.
export const crearProductoSchema = productoBase
  .extend({ stockInicial: nuevoLoteSchema.nullable().optional().default(null) })
  .refine(validarFraccion, { path: ['precioUnidad'], message: 'Para vender suelto, indica cuántas unidades trae el envase (más de 1)' });
export type CrearProductoDto = z.infer<typeof crearProductoSchema>;

export const listadoProductosSchema = listadoSchema.extend({
  // agotados: sin stock | stock_bajo: hasta su stock mínimo | por_vencer / vencidos: según sus lotes
  // (atajo de los indicadores; equivale a "stock" o "vencimiento")
  alerta: z.enum(['agotados', 'stock_bajo', 'por_vencer', 'vencidos']).optional(),
  stock: z.enum(['agotados', 'stock_bajo', 'con_stock'], { error: 'Estado de stock no válido' }).optional(),
  vencimiento: z.enum(['por_vencer', 'vencidos'], { error: 'Vencimiento no válido' }).optional(),
  // Varios valores: ?tipoIds=1,4&laboratorioIds=2
  tipoIds: listaIdsSchema('Tipo no válido'),
  presentacionIds: listaIdsSchema('Presentación no válida'),
  laboratorioIds: listaIdsSchema('Laboratorio no válido'),
});
export type ListadoProductosQuery = z.infer<typeof listadoProductosSchema>;

// GET /api/productos/exportar?formato=pdf&...mismos filtros del listado
export const exportarProductosSchema = listadoProductosSchema.extend({ formato: formatoSchema });
export type ExportarProductosQuery = z.infer<typeof exportarProductosSchema>;

export const ajusteSchema = z.object({
  // Positivo suma, negativo resta (ej: -2 por rotura)
  cantidad: cantidad()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((c) => c !== 0, 'La cantidad no puede ser 0'),
  motivo: z.string({ error: 'Escribe el motivo' }).trim().min(5, 'Explica el motivo (mínimo 5 caracteres)').max(200),
});
export type AjusteDto = z.infer<typeof ajusteSchema>;
