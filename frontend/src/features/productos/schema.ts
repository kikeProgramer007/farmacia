import { z } from 'zod';
import type { Producto, ProductoPayload } from './types';

const monto = (mensaje: string) => z.string().trim().regex(/^\d{1,8}(\.\d{1,2})?$/, mensaje);
const entero = (mensaje: string) => z.string().trim().regex(/^\d+$/, mensaje);

// Validación del formulario en el navegador (el backend vuelve a validar todo).
// Los campos se manejan como texto, igual que los inputs.
export const productoFormSchema = z
  .object({
    codigo: z.string().trim().min(1, 'Ingresa el código').max(50, 'Máximo 50 caracteres'),
    descripcion: z.string().trim().min(1, 'Ingresa el nombre del producto').max(200, 'Máximo 200 caracteres'),
    precio: monto('Precio no válido (máximo 2 decimales)').refine((v) => Number(v) > 0, 'El precio debe ser mayor a 0'),
    stockMinimo: entero('Ingresa un número entero (0 o más)'),
    unidadesPorEnvase: entero('Ingresa las unidades del envase').refine((v) => Number(v) >= 1, 'Mínimo 1'),
    venderSuelto: z.boolean(),
    precioUnidad: z.string(),
    tipoId: z.string().min(1, 'Selecciona el tipo'),
    presentacionId: z.string().min(1, 'Selecciona la presentación'),
    laboratorioId: z.string().min(1, 'Selecciona el laboratorio'),
    // Stock inicial (solo al crear)
    cargarStock: z.boolean(),
    cantidad: z.string(),
    costo: z.string(),
    numeroLote: z.string().max(50, 'Máximo 50 caracteres'),
    controlarVencimiento: z.boolean(),
    vencimiento: z.string(),
  })
  .superRefine((d, ctx) => {
    if (d.venderSuelto) {
      if (Number(d.unidadesPorEnvase) <= 1) {
        ctx.addIssue({ code: 'custom', path: ['unidadesPorEnvase'], message: 'Para vender suelto, el envase debe traer más de 1 unidad' });
      }
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(d.precioUnidad.trim()) || Number(d.precioUnidad) <= 0) {
        ctx.addIssue({ code: 'custom', path: ['precioUnidad'], message: 'Ingresa el precio por unidad' });
      }
    }
    if (!d.cargarStock) return;
    if (!/^\d+$/.test(d.cantidad.trim()) || Number(d.cantidad) < 1) {
      ctx.addIssue({ code: 'custom', path: ['cantidad'], message: 'Ingresa la cantidad (1 o más)' });
    }
    if (d.costo.trim() && !/^\d{1,8}(\.\d{1,2})?$/.test(d.costo.trim())) {
      ctx.addIssue({ code: 'custom', path: ['costo'], message: 'Costo no válido' });
    }
    if (d.controlarVencimiento && !/^\d{4}-\d{2}-\d{2}$/.test(d.vencimiento)) {
      ctx.addIssue({ code: 'custom', path: ['vencimiento'], message: 'Selecciona la fecha de vencimiento' });
    }
  });

export type ProductoForm = z.infer<typeof productoFormSchema>;

export const CAMPOS_PRODUCTO = [
  'codigo',
  'descripcion',
  'precio',
  'stockMinimo',
  'unidadesPorEnvase',
  'precioUnidad',
  'tipoId',
  'presentacionId',
  'laboratorioId',
] as const satisfies readonly (keyof ProductoForm)[];

export const productoVacio: ProductoForm = {
  codigo: '',
  descripcion: '',
  precio: '',
  stockMinimo: '10',
  unidadesPorEnvase: '1',
  venderSuelto: false,
  precioUnidad: '',
  tipoId: '',
  presentacionId: '',
  laboratorioId: '',
  cargarStock: true,
  cantidad: '1',
  costo: '',
  numeroLote: '',
  controlarVencimiento: true,
  vencimiento: '',
};

export function productoAFormulario(p: Producto): ProductoForm {
  return {
    ...productoVacio,
    codigo: p.codigo,
    descripcion: p.descripcion,
    precio: p.precio,
    stockMinimo: String(p.stockMinimo),
    unidadesPorEnvase: String(p.unidadesPorEnvase),
    venderSuelto: p.precioUnidad !== null,
    precioUnidad: p.precioUnidad ?? '',
    tipoId: String(p.tipo.id),
    presentacionId: String(p.presentacion.id),
    laboratorioId: String(p.laboratorio.id),
    cargarStock: false,
  };
}

export function formularioAPayload(f: ProductoForm, nuevo: boolean): ProductoPayload {
  return {
    codigo: f.codigo.trim(),
    descripcion: f.descripcion.trim(),
    precio: f.precio.trim(),
    stockMinimo: Number(f.stockMinimo),
    unidadesPorEnvase: Number(f.unidadesPorEnvase),
    precioUnidad: f.venderSuelto && Number(f.unidadesPorEnvase) > 1 ? f.precioUnidad.trim() : null,
    tipoId: Number(f.tipoId),
    presentacionId: Number(f.presentacionId),
    laboratorioId: Number(f.laboratorioId),
    ...(nuevo
      ? {
          stockInicial: f.cargarStock
            ? {
                cantidad: Number(f.cantidad),
                costo: f.costo.trim() || '0',
                numero: f.numeroLote.trim(),
                vencimiento: f.controlarVencimiento ? f.vencimiento : null,
              }
            : null,
        }
      : {}),
  };
}
