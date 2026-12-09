import type { ParametrosListado } from '@/shared/api/types';
import type { Empaque } from './empaques';

export interface Producto {
  id: number;
  codigo: string;
  descripcion: string;
  /** Nombre genérico / principio activo ('' si no se indicó). */
  nombreGenerico: string;
  imagen: string | null;
  /** Precio de venta de una unidad. */
  precio: string;
  precioCentavos: number;
  /** Precio de compra de una unidad. */
  precioCompra: string;
  precioCompraCentavos: number;
  existencia: number;
  stockMinimo: number;
  /** 0 = solo se vende por unidad. */
  unidadesPorTira: number;
  /** Precio del empaque; null = no se vende por empaque. */
  precioTira: string | null;
  precioTiraCentavos: number | null;
  empaque: Empaque;
  tipo: { id: number; nombre: string };
  presentacion: { id: number; nombre: string; nombreCorto: string };
  laboratorio: { id: number; nombre: string };
}

export type AlertaProducto = 'agotados' | 'stock_bajo';

export interface ResumenProductos {
  total: number;
  agotados: number;
  stockBajo: number;
}

export interface ParametrosProductos extends ParametrosListado {
  alerta?: AlertaProducto;
  stock?: 'agotados' | 'stock_bajo' | 'con_stock';
  tipoIds?: string;
  presentacionIds?: string;
  laboratorioIds?: string;
}

export interface ProductoPayload {
  codigo: string;
  descripcion: string;
  nombreGenerico: string;
  precio: string;
  precioCompra: string;
  stockMinimo: number;
  unidadesPorTira: number;
  precioTira: string | null;
  empaque: Empaque;
  tipoId: number;
  presentacionId: number;
  laboratorioId: number;
}
