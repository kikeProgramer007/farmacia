import { aCentavos, aMonto } from './dinero';
import type { ItemVentaPayload, LoteVenta, MetodoPago, ProductoVenta, VentaPayload } from './types';

// Estado del carrito de la caja como reducer puro: fácil de seguir y de probar.
// Una línea es un producto DE UN LOTE, por envase o por unidad suelta (clave "L<loteId>E" / "L<loteId>U"),
// o un servicio (clave "S<n>"). El stock de los lotes está en UNIDADES.

export interface LineaProducto {
  clave: string;
  tipo: 'producto';
  producto: ProductoVenta;
  lote: LoteVenta;
  /** true = unidades sueltas; false = envases completos */
  fraccion: boolean;
  cantidad: number;
  /** Descuento en Bs para toda la línea, como texto del input ("2.50"). */
  descuento: string;
}

export interface LineaServicio {
  clave: string;
  tipo: 'servicio';
  servicio: { id: number; nombre: string };
  /** Precio unitario como texto (se puede cambiar al cobrar). */
  precio: string;
  cantidad: number;
  descuento: string;
}

export type LineaCarrito = LineaProducto | LineaServicio;

export type AccionCarrito =
  | { tipo: 'agregarLote'; producto: ProductoVenta; lote: LoteVenta; fraccion?: boolean }
  | { tipo: 'agregarServicio'; servicio: { id: number; nombre: string }; precio: string }
  | { tipo: 'cantidad'; clave: string; cantidad: number }
  | { tipo: 'cambiarLote'; clave: string; loteId: number }
  | { tipo: 'cambiarFraccion'; clave: string; fraccion: boolean }
  | { tipo: 'descuento'; clave: string; descuento: string }
  | { tipo: 'precio'; clave: string; precio: string }
  | { tipo: 'quitar'; clave: string }
  /** Datos frescos del servidor (ej: cambió un precio): actualiza las líneas de esos productos. */
  | { tipo: 'actualizarProductos'; productos: ProductoVenta[] }
  | { tipo: 'vaciar' };

const MAX_SERVICIO = 100;
const claveLote = (loteId: number, fraccion: boolean) => `L${loteId}${fraccion ? 'U' : 'E'}`;

/** Unidades del lote que descuenta cada "1" de la línea. */
export const factor = (l: LineaProducto) => (l.fraccion ? 1 : l.producto.unidadesPorEnvase);

/** ¿El producto se puede vender por unidad suelta? */
export const fraccionable = (p: ProductoVenta) => p.unidadesPorEnvase > 1 && p.precioUnidadCentavos !== null;

/** Unidades de un lote ya ocupadas en el carrito (sin contar la línea `excepto`). */
function unidadesUsadas(lineas: LineaCarrito[], loteId: number, excepto?: string) {
  return lineas.reduce((s, l) => (l.tipo === 'producto' && l.lote.id === loteId && l.clave !== excepto ? s + l.cantidad * factor(l) : s), 0);
}

/** Cantidad máxima de la línea según lo que queda del lote. */
export function maximoLinea(l: LineaCarrito, lineas: LineaCarrito[]) {
  if (l.tipo === 'servicio') return MAX_SERVICIO;
  return Math.floor((l.lote.existencia - unidadesUsadas(lineas, l.lote.id, l.clave)) / factor(l));
}

function acotar(l: LineaCarrito, lineas: LineaCarrito[], cantidad: number): LineaCarrito {
  return { ...l, cantidad: Math.max(1, Math.min(Math.trunc(cantidad) || 1, Math.max(1, maximoLinea(l, lineas)))) };
}

export function carritoReducer(lineas: LineaCarrito[], accion: AccionCarrito): LineaCarrito[] {
  switch (accion.tipo) {
    case 'agregarLote': {
      const fraccion = Boolean(accion.fraccion);
      const clave = claveLote(accion.lote.id, fraccion);
      const existente = lineas.find((l) => l.clave === clave);
      // Agregar otra vez el mismo lote suma uno (sin pasar su saldo).
      if (existente) return lineas.map((l) => (l === existente ? acotar(l, lineas, l.cantidad + 1) : l));
      const nueva: LineaProducto = { clave, tipo: 'producto', producto: accion.producto, lote: accion.lote, fraccion, cantidad: 1, descuento: '' };
      if (maximoLinea(nueva, lineas) < 1) return lineas;
      return [...lineas, nueva];
    }
    case 'agregarServicio': {
      const n = lineas.filter((l) => l.tipo === 'servicio').reduce((m, l) => Math.max(m, Number(l.clave.slice(1))), 0) + 1;
      return [...lineas, { clave: `S${n}`, tipo: 'servicio', servicio: accion.servicio, precio: accion.precio, cantidad: 1, descuento: '' }];
    }
    case 'cantidad':
      return lineas.map((l) => (l.clave === accion.clave ? acotar(l, lineas, accion.cantidad) : l));
    case 'cambiarLote':
    case 'cambiarFraccion': {
      const linea = lineas.find((l) => l.clave === accion.clave);
      if (!linea || linea.tipo !== 'producto') return lineas;
      const lote = accion.tipo === 'cambiarLote' ? linea.producto.lotes.find((x) => x.id === accion.loteId) : linea.lote;
      const fraccion = accion.tipo === 'cambiarFraccion' ? accion.fraccion && fraccionable(linea.producto) : linea.fraccion;
      if (!lote || lote.estado === 'vencido') return lineas;
      const clave = claveLote(lote.id, fraccion);
      const resto = lineas.filter((l) => l !== linea);
      // Al pasar de envase a unidades se conserva la cantidad de unidades (2 cajas de 10 -> 20 unid.).
      const cantidad =
        accion.tipo === 'cambiarFraccion' && fraccion !== linea.fraccion
          ? fraccion
            ? linea.cantidad * linea.producto.unidadesPorEnvase
            : Math.max(1, Math.floor(linea.cantidad / linea.producto.unidadesPorEnvase))
          : linea.cantidad;
      const destino = resto.find((l) => l.clave === clave);
      // Si ya hay una línea igual en el carrito, se juntan las cantidades.
      if (destino) return resto.map((l) => (l === destino ? acotar(l, resto, l.cantidad + cantidad) : l));
      const nueva: LineaProducto = { ...linea, clave, lote, fraccion, cantidad };
      return lineas.map((l) => (l === linea ? acotar(nueva, resto, cantidad) : l));
    }
    case 'descuento':
      return lineas.map((l) => (l.clave === accion.clave ? { ...l, descuento: accion.descuento } : l));
    case 'precio':
      return lineas.map((l) => (l.clave === accion.clave && l.tipo === 'servicio' ? { ...l, precio: accion.precio } : l));
    case 'quitar':
      return lineas.filter((l) => l.clave !== accion.clave);
    case 'actualizarProductos': {
      const porId = new Map(accion.productos.map((p) => [p.id, p]));
      return lineas.map((l) => {
        if (l.tipo !== 'producto') return l;
        const fresco = porId.get(l.producto.id);
        if (!fresco) return l;
        const lote = fresco.lotes.find((x) => x.id === l.lote.id) ?? l.lote;
        const fraccion = l.fraccion && fraccionable(fresco);
        return acotar({ ...l, producto: fresco, lote, fraccion }, lineas, l.cantidad);
      });
    }
    case 'vaciar':
      return [];
  }
}

/**
 * Lote a usar al agregar un producto: el que vence primero y todavía tiene saldo
 * (descontando lo que ya está en el carrito). null si no queda nada vendible.
 */
export function loteSugerido(producto: ProductoVenta, lineas: LineaCarrito[], fraccion = false): LoteVenta | null {
  const necesita = fraccion ? 1 : producto.unidadesPorEnvase;
  for (const lote of producto.lotes) {
    if (lote.estado === 'vencido') continue;
    if (lote.existencia - unidadesUsadas(lineas, lote.id) >= necesita) return lote;
  }
  return null;
}

/** Precio por cada "1" de la línea (envase o unidad suelta). */
export function precioLinea(l: LineaProducto): number {
  return l.fraccion ? (l.producto.precioUnidadCentavos ?? 0) : l.producto.precioCentavos;
}

export interface CalculoLinea {
  precio: number;
  subtotal: number;
  descuento: number;
  total: number;
  error: string | null;
}

export function calcularLinea(l: LineaCarrito): CalculoLinea {
  const precio = l.tipo === 'producto' ? precioLinea(l) : aCentavos(l.precio);
  if (precio === null || precio <= 0) {
    return { precio: 0, subtotal: 0, descuento: 0, total: 0, error: precio === null ? 'Precio no válido' : 'Ingresa el precio' };
  }
  const subtotal = precio * l.cantidad;
  const descuento = aCentavos(l.descuento);
  if (descuento === null) return { precio, subtotal, descuento: 0, total: subtotal, error: 'Descuento no válido' };
  if (descuento > subtotal) return { precio, subtotal, descuento, total: subtotal, error: 'Mayor al importe' };
  return { precio, subtotal, descuento, total: subtotal - descuento, error: null };
}

export interface Totales {
  unidades: number;
  subtotal: number;
  descuentos: number;
  total: number;
  servicios: number;
  hayErrores: boolean;
}

export function calcularTotales(lineas: LineaCarrito[]): Totales {
  return lineas.reduce<Totales>(
    (t, l) => {
      const c = calcularLinea(l);
      return {
        unidades: t.unidades + (l.tipo === 'producto' ? l.cantidad * factor(l) : 0),
        subtotal: t.subtotal + c.subtotal,
        descuentos: t.descuentos + (c.error ? 0 : c.descuento),
        total: t.total + c.total,
        servicios: t.servicios + (l.tipo === 'servicio' ? c.total : 0),
        hayErrores: t.hayErrores || c.error !== null,
      };
    },
    { unidades: 0, subtotal: 0, descuentos: 0, total: 0, servicios: 0, hayErrores: false },
  );
}

export interface Pago {
  metodo: MetodoPago;
  /** Solo en mixto: monto por QR en centavos. */
  qr: number;
  /** Efectivo entregado por el cliente (para el cambio), en centavos. */
  recibido: number | null;
}

export function aPayload(lineas: LineaCarrito[], clienteId: number, pago: Pago): VentaPayload {
  const items: ItemVentaPayload[] = lineas.map((l) => {
    const c = calcularLinea(l);
    return l.tipo === 'producto'
      ? { tipo: 'producto', loteId: l.lote.id, cantidad: l.cantidad, fraccion: l.fraccion, descuento: aMonto(c.descuento), precioEsperado: aMonto(precioLinea(l)) }
      : { tipo: 'servicio', servicioId: l.servicio.id, cantidad: l.cantidad, precio: aMonto(c.precio), descuento: aMonto(c.descuento) };
  });
  return {
    clienteId,
    items,
    pago: { metodo: pago.metodo, qr: aMonto(pago.metodo === 'mixto' ? pago.qr : 0) },
    importeRecibido: pago.recibido === null ? null : aMonto(pago.recibido),
  };
}

/** Cuánto se paga en efectivo y por QR según el método; con error si el monto QR no es válido. */
export function repartirPago(total: number, metodo: MetodoPago, montoQr: string): { efectivo: number; qr: number; error: string | null } {
  if (metodo === 'efectivo') return { efectivo: total, qr: 0, error: null };
  if (metodo === 'qr') return { efectivo: 0, qr: total, error: null };
  const qr = aCentavos(montoQr);
  if (qr === null) return { efectivo: total, qr: 0, error: 'Monto no válido' };
  if (qr <= 0 || qr >= total) return { efectivo: total - Math.min(qr, total), qr, error: 'Debe ser mayor a 0 y menor al total' };
  return { efectivo: total - qr, qr, error: null };
}
