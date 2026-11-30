export type EstadoLote = 'vencido' | 'por_vencer' | 'ok';

// Lote con stock de un producto (el buscador los manda del que vence primero al último).
export interface LoteVenta {
  id: number;
  numero: string;
  vencimiento: string | null;
  existencia: number;
  estado: EstadoLote;
}

// Producto tal como lo devuelve el buscador de la caja.
export interface ProductoVenta {
  id: number;
  codigo: string;
  descripcion: string;
  presentacion: string;
  laboratorio: string;
  precio: string;
  precioCentavos: number;
  /** Unidades que trae el envase (el stock de los lotes está en unidades) */
  unidadesPorEnvase: number;
  /** Precio por unidad suelta; null = no se vende suelto */
  precioUnidad: string | null;
  precioUnidadCentavos: number | null;
  existencia: number;
  /** URL de la foto (null si no tiene). */
  imagen: string | null;
  coincidenciaExacta: boolean;
  lotes: LoteVenta[];
}

export type MetodoPago = 'efectivo' | 'qr' | 'mixto';

export interface ClienteVenta {
  id: number;
  nombre: string;
  telefono: string;
}

export type ItemVentaPayload =
  | { tipo: 'producto'; loteId: number; cantidad: number; fraccion: boolean; descuento: string; precioEsperado: string }
  | { tipo: 'servicio'; servicioId: number; cantidad: number; precio: string; descuento: string };

export interface VentaPayload {
  clienteId: number;
  items: ItemVentaPayload[];
  pago: { metodo: MetodoPago; qr: string };
  importeRecibido: string | null;
}

export interface VentaRegistrada {
  id: number;
  fecha: string;
  cliente: { id: number; nombre: string };
  usuario: { id: number; nombre: string };
  total: string;
  pago: { metodo: MetodoPago; efectivo: string; qr: string };
  importeRecibido: string | null;
  cambio: string | null;
  /** null si la venta está vigente. */
  anulacion: { fecha: string; motivo: string; usuario: { id: number; nombre: string } | null } | null;
  detalles: {
    id: number;
    tipo: 'producto' | 'servicio';
    descripcion: string;
    codigo: string;
    lote: { id: number; numero: string; vencimiento: string | null } | null;
    fraccion: boolean;
    cantidad: number;
    precio: string;
    descuento: string;
    total: string;
  }[];
}

export interface VentaResumen {
  id: number;
  fecha: string;
  cliente: string;
  usuario: string;
  productos: number;
  total: string;
  metodoPago: MetodoPago;
  anulada: boolean;
}

export type EstadoVenta = 'todas' | 'validas' | 'anuladas';
