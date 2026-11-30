import { useCallback, useEffect, useReducer, useState } from 'react';
import { ApiError } from '@/shared/api/http';
import { ventasApi } from './api';
import { notificar } from '@/shared/lib/notificar';
import { Widget } from '@/shared/ui/Widget';
import { BuscadorProductos } from './BuscadorProductos';
import { CarritoTabla } from './CarritoTabla';
import { PanelCobro } from './PanelCobro';
import { ServiciosRapidos } from './ServiciosRapidos';
import { VentaExitosaModal } from './VentaExitosaModal';
import { aPayload, calcularTotales, carritoReducer, fraccionable, loteSugerido, repartirPago } from './carrito';
import { AbrirCajaModal, BarraTurno, TicketCajaModal } from '@/features/caja/TurnoCaja';
import { turnoKeys, useTurnoActual, type TurnoCaja } from '@/features/caja/turnos';
import { useQueryClient } from '@tanstack/react-query';
import { aCentavos } from './dinero';
import { useRegistrarVenta } from './hooks';
import type { ClienteVenta, LoteVenta, MetodoPago, ProductoVenta, VentaRegistrada } from './types';
import { formatearFecha } from '@/features/productos/fechas';
import { reproducirSonido } from '@/shared/lib/sonidos';

const PUBLICO_GENERAL: ClienteVenta = { id: 1, nombre: 'Público general', telefono: '' };

// Pantalla de caja: buscar/escanear productos, armar el carrito y cobrar.
export function NuevaVentaPage() {
  const [lineas, despachar] = useReducer(carritoReducer, []);
  const [cliente, setCliente] = useState<ClienteVenta>(PUBLICO_GENERAL);
  const [recibido, setRecibido] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [montoQr, setMontoQr] = useState('');
  const [ventaHecha, setVentaHecha] = useState<VentaRegistrada | null>(null);
  const [enfocar, setEnfocar] = useState(0);
  const registrar = useRegistrarVenta();
  const turno = useTurnoActual();
  const [cierre, setCierre] = useState<TurnoCaja | null>(null);
  const queryClient = useQueryClient();
  const totales = calcularTotales(lineas);

  const reiniciar = useCallback(() => {
    despachar({ tipo: 'vaciar' });
    setCliente(PUBLICO_GENERAL);
    setRecibido('');
    setMetodo('efectivo');
    setMontoQr('');
    setVentaHecha(null);
    setEnfocar((n) => n + 1);
  }, []);

  // Trae datos frescos (precio, lotes) de los productos del carrito: se usa si el servidor
  // rechaza la venta porque cambió un precio u otra caja vendió el stock.
  const refrescarCarrito = useCallback(async () => {
    const codigos = [...new Set(lineas.flatMap((l) => (l.tipo === 'producto' ? [l.producto.codigo] : [])))];
    const resultados = await Promise.all(codigos.map((c) => ventasApi.buscarProductos(c).catch(() => [])));
    const frescos = resultados.flatMap((lista, i) => lista.filter((p) => p.codigo === codigos[i]));
    despachar({ tipo: 'actualizarProductos', productos: frescos });
  }, [lineas]);

  const cobrar = useCallback(async () => {
    if (lineas.length === 0 || totales.hayErrores || registrar.isPending) return;
    const reparto = repartirPago(totales.total, metodo, montoQr);
    if (reparto.error) return;
    const recibidoCentavos = reparto.efectivo > 0 && recibido.trim() ? aCentavos(recibido) : null;
    if (recibidoCentavos !== null && recibidoCentavos < reparto.efectivo) return;
    try {
      const venta = await registrar.mutateAsync(aPayload(lineas, cliente.id, { metodo, qr: reparto.qr, recibido: recibidoCentavos }));
      setVentaHecha(venta);
    } catch (error) {
      // Cambió un precio (u otra caja vendió el stock): traer datos frescos de los productos del carrito.
      if (error instanceof ApiError && error.codigo === 'CAJA_CERRADA') {
        // La caja se cerró (ej: desde otra pestaña): pedir abrirla otra vez, sin perder el carrito.
        queryClient.setQueryData(turnoKeys.actual, null);
      } else if (error instanceof ApiError && error.status === 409) void refrescarCarrito();
      notificar.error(error);
    }
  }, [lineas, totales, recibido, cliente.id, registrar, metodo, montoQr, refrescarCarrito, queryClient]);

  // Atajos de teclado: F9 cobra; Enter en la confirmación empieza otra venta.
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        if (!ventaHecha) void cobrar();
      }
      if (e.key === 'Enter' && ventaHecha && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        reiniciar();
      }
    };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, [cobrar, reiniciar, ventaHecha]);

  // Enter / lector: el lote que vence primero y todavía tiene saldo.
  const agregarProducto = (producto: ProductoVenta) => {
    const lote = loteSugerido(producto, lineas);
    // Si ya no alcanza para un envase completo pero se vende suelto, se agrega por unidad.
    if (!lote && fraccionable(producto)) {
      const suelto = loteSugerido(producto, lineas, true);
      if (suelto) {
        agregarLote(producto, suelto, true);
        notificar.info(`No queda un envase completo de "${producto.descripcion}": se agregó por unidad`);
        return;
      }
    }
    if (!lote) {
      const vendible = producto.lotes.some((l) => l.estado !== 'vencido');
      notificar.error(
        vendible
          ? `Ya agregaste todo el stock de "${producto.descripcion}"`
          : producto.lotes.length
            ? `"${producto.descripcion}" solo tiene lotes vencidos: retíralos de la estantería`
            : `"${producto.descripcion}" no tiene stock`,
      );
      return;
    }
    agregarLote(producto, lote);
  };

  const agregarLote = (producto: ProductoVenta, lote: LoteVenta, fraccion = false) => {
    // Un lote con menos de un envase completo solo se puede vender por unidad.
    const suelto = fraccion || (fraccionable(producto) && lote.existencia < producto.unidadesPorEnvase);
    if (!suelto && lote.existencia < producto.unidadesPorEnvase) {
      notificar.error(`A ese lote le quedan ${lote.existencia} unidades: no alcanza para un envase completo`);
      return;
    }
    despachar({ tipo: 'agregarLote', producto, lote, fraccion: suelto });
    reproducirSonido('venta');
    if (lote.estado === 'por_vencer' && lote.vencimiento) {
      notificar.info(`Lote por vencer (${formatearFecha(lote.vencimiento)}): véndelo primero`);
    }
  };

  const vaciar = async () => {
    if (await notificar.confirmar('¿Vaciar la venta?', 'Se quitarán todos los productos del carrito.', 'Sí, vaciar')) reiniciar();
  };

  const sinCaja = turno.isSuccess && !turno.data && !cierre;

  return (
    <>
      {turno.data && <BarraTurno turno={turno.data} onCerrada={(t) => { setCierre(t); reiniciar(); }} />}
    <div className="row pantalla-venta">
      <div className="col-xs-12 col-md-8">
        <Widget
          titulo={`Detalle de la venta${lineas.length ? ` (${lineas.length})` : ''}`}
          icono="shopping-cart"
          sinRelleno
        >
          <div className="padding-buscador">
            <BuscadorProductos onAgregar={agregarProducto} onAgregarLote={agregarLote} enfocar={enfocar} />
            <ServiciosRapidos
              onAgregar={(s) => {
                despachar({ tipo: 'agregarServicio', servicio: { id: s.id, nombre: s.nombre }, precio: s.precioCentavos > 0 ? s.precio : '' });
                reproducirSonido('venta');
              }}
            />
          </div>
          <CarritoTabla lineas={lineas} despachar={despachar} />
        </Widget>
      </div>
      <div className="col-xs-12 col-md-4">
        <Widget titulo="Cobro" icono="money">
          <PanelCobro
            totales={totales}
            cliente={cliente}
            onCambiarCliente={setCliente}
            metodo={metodo}
            onCambiarMetodo={setMetodo}
            montoQr={montoQr}
            onCambiarQr={setMontoQr}
            recibido={recibido}
            onCambiarRecibido={setRecibido}
            cobrando={registrar.isPending}
            onCobrar={() => void cobrar()}
            onVaciar={() => void vaciar()}
            hayLineas={lineas.length > 0}
          />
        </Widget>
      </div>

      {ventaHecha && <VentaExitosaModal venta={ventaHecha} onNuevaVenta={reiniciar} />}
      {sinCaja && <AbrirCajaModal />}
      {cierre && <TicketCajaModal turno={cierre} onCerrar={() => setCierre(null)} />}
    </div>
    </>
  );
}
