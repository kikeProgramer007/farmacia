export interface ProductoCompra {
  id: number;
  codigo: string;
  descripcion: string;
  presentacion: string;
  laboratorio: string;
  precio: string;
  existencia: number;
  /** Unidades que trae el envase: la compra se carga por envase. */
  unidadesPorEnvase: number;
  exacto: boolean;
}

export interface ItemCompraPayload {
  productoId: number;
  cantidad: number;
  costo: string;
  vencimiento: string | null;
  numero: string;
  precioVenta: string | null;
}

export interface CompraPayload {
  proveedorId: number | null;
  documento: string;
  observacion: string;
  items: ItemCompraPayload[];
}

export interface Compra {
  id: number;
  fecha: string;
  documento: string;
  observacion: string;
  proveedor: { id: number; nombre: string } | null;
  usuario: { id: number; nombre: string };
  total: string;
  anulacion: { fecha: string; motivo: string; usuario: { id: number; nombre: string } | null } | null;
  items: {
    loteId: number;
    producto: { id: number; codigo: string; descripcion: string; presentacion: string };
    numero: string;
    vencimiento: string | null;
    unidadesPorEnvase: number;
    /** Envases comprados */
    cantidad: number;
    unidades: number;
    existencia: number;
    costo: string;
    subtotal: string;
  }[];
}

export interface CompraResumen {
  id: number;
  fecha: string;
  proveedor: string;
  documento: string;
  usuario: string;
  productos: number;
  total: string;
  anulada: boolean;
}
