import type { ParametrosListado } from '@/shared/api/types';

export type EstadoLote = 'vencido' | 'por_vencer' | 'ok';

export interface Producto {
  id: number;
  codigo: string;
  descripcion: string;
  /** URL de la foto (null si no tiene). */
  imagen: string | null;
  precio: string; // "10.50"
  precioCentavos: number;
  /** Total en stock (suma de sus lotes). */
  existencia: number;
  stockMinimo: number;
  /** Venta fraccionada: unidades que trae el envase (1 = no se fracciona). El stock está en unidades. */
  unidadesPorEnvase: number;
  /** Precio de una unidad suelta; null = no se vende suelto. */
  precioUnidad: string | null;
  /** Vencimiento del lote que vence primero; null si ninguno controla vencimiento. */
  proximoVencimiento: string | null;
  /** La peor situación entre sus lotes con stock. */
  alertaVencimiento: 'vencido' | 'por_vencer' | null;
  lotesConStock: number;
  tipo: { id: number; nombre: string };
  presentacion: { id: number; nombre: string; nombreCorto: string };
  laboratorio: { id: number; nombre: string };
}

export interface Lote {
  id: number;
  numero: string;
  vencimiento: string | null;
  estado: EstadoLote;
  existencia: number;
  cantidadInicial: number;
  costo: string;
  ingreso: string; // fecha ISO
  compra: { id: number; proveedor: string; documento: string; fecha: string } | null;
}

export type AlertaProducto = 'agotados' | 'stock_bajo' | 'por_vencer' | 'vencidos';

export interface ResumenProductos {
  total: number;
  agotados: number;
  stockBajo: number;
  porVencer: number;
  vencidos: number;
  diasPorVencer: number;
}

export interface ParametrosProductos extends ParametrosListado {
  alerta?: AlertaProducto;
  stock?: 'agotados' | 'stock_bajo' | 'con_stock';
  vencimiento?: 'por_vencer' | 'vencidos';
  /** Varios: se envían separados por coma. */
  tipoIds?: string;
  presentacionIds?: string;
  laboratorioIds?: string;
}

export interface NuevoLotePayload {
  cantidad: number;
  vencimiento: string | null;
  costo: string;
  numero: string;
}

// Lo que se envía al backend al crear o editar. El stock solo entra por
// stock inicial (al crear), compras o ajustes.
export interface ProductoPayload {
  codigo: string;
  descripcion: string;
  precio: string;
  stockMinimo: number;
  unidadesPorEnvase: number;
  precioUnidad: string | null;
  tipoId: number;
  presentacionId: number;
  laboratorioId: number;
  stockInicial?: NuevoLotePayload | null;
}
