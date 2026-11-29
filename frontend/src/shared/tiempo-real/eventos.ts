// Eventos que envía el backend (ver backend/src/eventos/eventos.gateway.ts).
export interface EventosServidor {
  'productos:actualizados': (datos: { ids: number[]; motivo: 'venta' | 'edicion' | 'anulacion' }) => void;
  'venta:registrada': (datos: { id: number; total: string; cliente: string; usuario: { id: number; nombre: string } }) => void;
  'venta:anulada': (datos: { id: number; total: string; usuario: { id: number; nombre: string } }) => void;
}
