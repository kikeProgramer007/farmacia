import { z } from 'zod';
import { montoSchema } from '../common/dinero.js';
import { listadoSchema } from '../common/paginacion.js';
import { formatoSchema } from '../exportacion/exportacion.types.js';
import { listaIdsSchema } from '../common/listas.js';
import { nuevoLoteSchema } from '../productos/productos.schemas.js';

const itemSchema = nuevoLoteSchema.extend({
  productoId: z.coerce.number({ error: 'Producto no válido' }).int().min(1, 'Producto no válido'),
  // Opcional: actualizar el precio de venta del producto con esta compra
  precioVenta: montoSchema('Precio de venta no válido')
    .refine((c) => c > 0, 'El precio de venta debe ser mayor a 0')
    .nullable()
    .optional()
    .default(null),
});

export const crearCompraSchema = z.object({
  proveedorId: z.coerce.number({ error: 'Proveedor no válido' }).int().min(1, 'Proveedor no válido').nullable().optional().default(null),
  documento: z.string().trim().max(50, 'Máximo 50 caracteres').optional().default(''),
  observacion: z.string().trim().max(300, 'Máximo 300 caracteres').optional().default(''),
  items: z.array(itemSchema, { error: 'Agrega productos a la compra' }).min(1, 'Agrega al menos un producto').max(300),
});
export type CrearCompraDto = z.infer<typeof crearCompraSchema>;

export const listadoComprasSchema = listadoSchema.extend({
  desde: z.iso.date('Fecha no válida').optional(),
  hasta: z.iso.date('Fecha no válida').optional(),
  estado: z.enum(['todas', 'validas', 'anuladas'], { error: 'Estado no válido' }).optional().default('todas'),
  // Varios valores: ?proveedorIds=1,3&usuarioIds=2
  proveedorIds: listaIdsSchema('Proveedor no válido'),
  usuarioIds: listaIdsSchema('Usuario no válido'),
});
export type ListadoComprasQuery = z.infer<typeof listadoComprasSchema>;

// GET /api/compras/exportar?formato=pdf&...mismos filtros del listado
export const exportarComprasSchema = listadoComprasSchema.extend({ formato: formatoSchema });
export type ExportarComprasQuery = z.infer<typeof exportarComprasSchema>;

// Motivos de anulación: se elige uno de la lista y se describe qué pasó.
export const MOTIVOS_ANULAR_COMPRA = [
  'Compra registrada dos veces',
  'Error en cantidades o costos',
  'Producto o proveedor equivocado',
  'Mercadería devuelta al proveedor',
  'Otro',
] as const;

export const anularCompraSchema = z.object({
  tipo: z.enum(MOTIVOS_ANULAR_COMPRA, { error: 'Elige el motivo de la anulación' }),
  descripcion: z
    .string({ error: 'Describe qué pasó' })
    .trim()
    .min(5, 'Describe qué pasó (mínimo 5 caracteres)')
    .max(150, 'Máximo 150 caracteres'),
});
export type AnularCompraDto = z.infer<typeof anularCompraSchema>;

export const buscarSchema = z.object({ q: z.string().trim().max(100).optional().default('') });
export type BuscarQuery = z.infer<typeof buscarSchema>;
