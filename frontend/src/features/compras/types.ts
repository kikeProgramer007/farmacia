export interface ProductoCompra {
  id: number;
  codigo: string;
  descripcion: string;
  nombreGenerico: string;
  presentacion: string;
  laboratorio: string;
  imagen: string | null;
  precio: string;
  precioCompra: string;
  existencia: number;
  stockMinimo: number;
  exacto: boolean;
  /** Última compra de este producto al proveedor elegido; null = nunca se le compró. */
  delProveedor: { fecha: string; costo: string } | null;
}

export interface ItemCompraPayload {
  productoId: number;
  cantidad: number;
  costo: string;
  /** Fecha ISO aaaa-mm-dd; null = este lote no controla vencimiento. */
  vencimiento?: string | null;
  /** Fecha de fabricación (opcional). */
  fabricado?: string | null;
  /** Fecha en que se compró / recibió el lote. */
  comprado?: string | null;
  /** N° de lote del fabricante (opcional). */
  numero?: string;
  /** Si viene, actualiza el precio de venta del producto. */
  precioVenta?: string | null;
}

export interface CompraPayload {
  proveedorId: number | null;
  documento: string;
  observacion: string;
  /** Fecha de compra (aaaa-mm-dd); aplica a la cabecera y a los lotes. */
  fecha?: string;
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
    id: number;
    producto: { id: number; codigo: string; descripcion: string; presentacion: string };
    cantidad: number;
    costo: string;
    subtotal: string;
  }[];
}

export interface CompraResumen {
  id: number;
  fecha: string;
  proveedor: string;
  documento: string;
  observacion: string;
  /** Registrado desde el modal Ingreso de stock. */
  ingresoStock: boolean;
  usuario: string;
  productos: number;
  total: string;
  anulada: boolean;
}
