// Motivos de anulación (deben coincidir con los del backend: ventas.schemas.ts y compras.schemas.ts).
export const MOTIVOS_ANULAR_VENTA = [
  'Devolución del cliente',
  'Cambio por otro producto',
  'Error al registrar la venta',
  'Venta duplicada',
  'Otro',
] as const;

export const MOTIVOS_ANULAR_COMPRA = [
  'Compra registrada dos veces',
  'Error en cantidades o costos',
  'Producto o proveedor equivocado',
  'Mercadería devuelta al proveedor',
  'Otro',
] as const;
