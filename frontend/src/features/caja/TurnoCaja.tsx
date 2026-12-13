import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/shared/ui/Modal';
import { notificar } from '@/shared/lib/notificar';
import { aCentavos, aMonto } from '@/features/ventas/dinero';
import { formatearFechaHora, formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { ventasApi } from '@/features/ventas/api';
import { TicketVisor } from '@/features/ventas/TicketVisor';
import { VisorPdf } from '@/shared/ui/VisorPdf';
import { turnosApi, useAbrirCaja, useCerrarCaja, type TurnoCaja } from './turnos';
import { AlertaError } from '@/shared/ui/AlertaError';
import { Tooltip } from '@/shared/ui/Tooltip';
import { InputMonto } from '@/shared/ui/InputMonto';

const montoValido = (t: string) => aCentavos(t) !== null;

// ---------------------------------------------------------------------------
// Apertura: se pide el fondo de cambio con el que empieza la caja.
// En "Nueva venta" no se puede cerrar (hace falta la caja para vender); desde el arqueo sí.
export function AbrirCajaModal({ onCerrar }: { onCerrar?: () => void } = {}) {
  const [monto, setMonto] = useState('');
  const [montoQr, setMontoQr] = useState('');
  const abrir = useAbrirCaja();
  const valido = montoValido(monto);
  const validoQr = montoValido(montoQr);
  const total = (aCentavos(monto) ?? 0) + (aCentavos(montoQr) ?? 0);
  const enviar = async () => {
    if (!valido || !validoQr) return;
    try {
      await abrir.mutateAsync({ montoInicial: aMonto(aCentavos(monto) ?? 0), montoInicialQr: aMonto(aCentavos(montoQr) ?? 0) });
      notificar.exito('Caja abierta');
      onCerrar?.();
    } catch (e) {
      notificar.error(e);
    }
  };
  return (
    <Modal abierto tamano="sm" icono="unlock" titulo="Abrir caja" onCerrar={onCerrar ?? (() => undefined)} ocupado={!onCerrar || abrir.isPending}
      pie={
        <>
        {onCerrar && <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cancelar</button>}
        <button type="button" className="btn btn-sm btn-primary" disabled={!valido || !validoQr || abrir.isPending} onClick={() => void enviar()}>
          <i className={`ace-icon fa ${abrir.isPending ? 'fa-spinner fa-spin' : 'fa-unlock'}`} aria-hidden="true" /> Abrir caja
        </button>
        </>
      }>
      <form onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <p className="text-muted">{onCerrar ? 'Abre tu caja con el dinero de cambio que tienes en el cajón.' : 'Para vender, primero abre tu caja con el dinero de cambio que tienes en el cajón.'}</p>
        <div className={`form-group form-group-sm${valido ? '' : ' has-error'}`}>
          <label htmlFor="fondoCaja">Fondo inicial (efectivo en el cajón)</label>
          <div className="input-group">
            <span className="input-group-addon">Bs</span>
            <InputMonto id="fondoCaja" className="form-control text-right" placeholder="0.00" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
          </div>
          {!valido && <small className="help-block">Monto no válido</small>}
        </div>
        <div className={`form-group form-group-sm${validoQr ? '' : ' has-error'}`}>
          <label htmlFor="fondoQr">Saldo en la cuenta QR</label>
          <div className="input-group">
            <span className="input-group-addon"><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Bs</span>
            <InputMonto id="fondoQr" className="form-control text-right" placeholder="0.00" value={montoQr} onChange={(e) => setMontoQr(e.target.value)} />
          </div>
          {validoQr ? (
            <small className="help-block">Lo que muestra la app del banco ahora (referencia; si no lo sabes, deja 0).</small>
          ) : (
            <small className="help-block">Monto no válido</small>
          )}
        </div>
        <p className="fondo-total-caja">Fondo total inicial <strong>Bs {aMonto(total)}</strong></p>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Barra de la caja abierta: hora, fondo, efectivo esperado; mis ventas, ticket de caja y cerrar caja.
export function BarraTurno({ turno, onCerrada }: { turno: TurnoCaja; onCerrada: (t: TurnoCaja) => void }) {
  const [verMias, setVerMias] = useState(false);
  const [verTicket, setVerTicket] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  return (
    <div className="barra-turno">
      <span className="barra-turno-dato"><i className="ace-icon fa fa-unlock" aria-hidden="true" /> Caja abierta <strong>{formatearFechaHoraCorta(turno.abiertaEn)}</strong></span>
      <span className="barra-turno-dato hidden-xs"><i className="ace-icon fa fa-database" aria-hidden="true" /> Fondo <strong>Bs {turno.montoInicial}</strong></span>
      <span className="barra-turno-dato"><i className="ace-icon fa fa-shopping-cart" aria-hidden="true" /> Ventas <strong>{turno.ventas}</strong></span>
      <span className="barra-turno-dato hidden-xs"><i className="ace-icon fa fa-money" aria-hidden="true" /> Efectivo en caja <strong>Bs {turno.esperado}</strong></span>
      <span className="barra-turno-dato hidden-xs"><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> QR <strong>Bs {turno.cuentaQr.esperado}</strong></span>
      <span className="barra-turno-acciones">
        <Tooltip texto="Ver ventas del turno">
          <button type="button" className="btn btn-minier btn-white btn-info" onClick={() => setVerMias(true)}>
            <i className="ace-icon fa fa-list" aria-hidden="true" /> Mis ventas
          </button>
        </Tooltip>
        <Tooltip texto="Imprimir ticket (sin cerrar)">
          <button type="button" className="btn btn-minier btn-white btn-success" onClick={() => setVerTicket(true)}>
            <i className="ace-icon fa fa-print" aria-hidden="true" /> Ticket de caja
          </button>
        </Tooltip>
        <Tooltip texto="Cerrar la caja">
          <button type="button" className="btn btn-minier btn-white btn-danger" onClick={() => setCerrando(true)}>
            <i className="ace-icon fa fa-lock" aria-hidden="true" /> Cerrar caja
          </button>
        </Tooltip>
      </span>
      {verMias && <MisVentasModal onCerrar={() => setVerMias(false)} />}
      {verTicket && <TicketCajaModal turno={turno} onCerrar={() => setVerTicket(false)} />}
      {cerrando && <CerrarCajaModal turno={turno} onCerrar={() => setCerrando(false)} onCerrada={(t) => { setCerrando(false); onCerrada(t); }} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cierre: el vendedor cuenta el efectivo y se guarda la diferencia (sobrante / faltante).
export function CerrarCajaModal({ turno, onCerrar, onCerrada }: { turno: TurnoCaja; onCerrar: () => void; onCerrada: (t: TurnoCaja) => void }) {
  const [contado, setContado] = useState('');
  const [observacion, setObservacion] = useState('');
  const cerrar = useCerrarCaja();
  const contadoC = contado.trim() ? aCentavos(contado) : null;
  const esperadoC = aCentavos(turno.esperado) ?? 0;
  const diferencia = contadoC === null ? null : contadoC - esperadoC;
  const enviar = async () => {
    if (contadoC === null) return;
    if (diferencia !== 0 && !observacion.trim()
      && !(await notificar.confirmar('Hay diferencia', `La caja tiene un ${diferencia! > 0 ? 'sobrante' : 'faltante'} de Bs ${aMonto(Math.abs(diferencia!))}. ¿Cerrar igual?`, 'Sí, cerrar'))) return;
    try {
      onCerrada(await cerrar.mutateAsync({ contado: aMonto(contadoC), observacion: observacion.trim() }));
    } catch (e) {
      notificar.error(e);
    }
  };
  return (
    <Modal abierto tamano="sm" icono="lock" titulo="Cerrar caja" onCerrar={onCerrar} ocupado={cerrar.isPending}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn btn-sm btn-danger" disabled={contadoC === null || cerrar.isPending} onClick={() => void enviar()}>
            <i className={`ace-icon fa ${cerrar.isPending ? 'fa-spinner fa-spin' : 'fa-lock'}`} aria-hidden="true" /> Cerrar caja
          </button>
        </>
      }>
      <form onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <table className="table table-condensed tabla-cierre">
          <tbody>
            <tr><td>Fondo inicial</td><td className="text-right">{turno.montoInicial}</td></tr>
            <tr><td>Cobrado en efectivo ({turno.ventas} ventas)</td><td className="text-right">{turno.efectivo}</td></tr>
            {turno.gastos.cantidad > 0 && (
              <tr><td>Gastos pagados de la caja ({turno.gastos.cantidad})</td><td className="text-right text-danger">-{turno.gastos.total}</td></tr>
            )}
            {turno.compras.cantidad > 0 && (
              <tr><td>Compras pagadas de la caja ({turno.compras.cantidad})</td><td className="text-right text-danger">-{turno.compras.total}</td></tr>
            )}
            {turno.otrosIngresos.cantidad > 0 && (
              <tr><td>Otros ingresos en efectivo ({turno.otrosIngresos.cantidad})</td><td className="text-right">{turno.otrosIngresos.total}</td></tr>
            )}
            <tr className="fila-total"><td>Debe haber en el cajón</td><td className="text-right">Bs {turno.esperado}</td></tr>
          </tbody>
        </table>
        <table className="table table-condensed tabla-cierre tabla-cierre-qr">
          <caption><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Cuenta QR <small className="text-muted">(referencia)</small></caption>
          <tbody>
            <tr><td>Saldo QR al abrir</td><td className="text-right">{turno.cuentaQr.inicial}</td></tr>
            <tr><td>Cobrado por QR</td><td className="text-right">{turno.cuentaQr.ventas}</td></tr>
            {Number(turno.cuentaQr.otrosIngresos) > 0 && <tr><td>Otros ingresos por QR</td><td className="text-right">{turno.cuentaQr.otrosIngresos}</td></tr>}
            {Number(turno.cuentaQr.gastos) > 0 && <tr><td>Gastos pagados por QR</td><td className="text-right text-danger">-{turno.cuentaQr.gastos}</td></tr>}
            {Number(turno.cuentaQr.compras) > 0 && <tr><td>Compras pagadas por QR</td><td className="text-right text-danger">-{turno.cuentaQr.compras}</td></tr>}
            <tr className="fila-total"><td>Debe haber en la cuenta QR</td><td className="text-right">Bs {turno.cuentaQr.esperado}</td></tr>
          </tbody>
        </table>
        <div className={`form-group form-group-sm${contado.trim() && contadoC === null ? ' has-error' : ''}`}>
          <label htmlFor="contadoCaja">Efectivo contado</label>
          <div className="input-group">
            <span className="input-group-addon">Bs</span>
            <InputMonto id="contadoCaja" className="form-control text-right" placeholder="0.00" autoFocus value={contado} onChange={(e) => setContado(e.target.value)} />
          </div>
        </div>
        {diferencia !== null && (
          <p className={`diferencia-caja ${diferencia === 0 ? 'green' : diferencia > 0 ? 'blue' : 'red'}`}>
            {diferencia === 0 ? 'La caja cuadra' : `${diferencia > 0 ? 'Sobrante' : 'Faltante'}: Bs ${aMonto(Math.abs(diferencia))}`}
          </p>
        )}
        <div className="form-group form-group-sm">
          <label htmlFor="obsCaja">Observación {diferencia ? '(explica la diferencia)' : '(opcional)'}</label>
          <textarea id="obsCaja" className="form-control" rows={2} maxLength={300} value={observacion} onChange={(e) => setObservacion(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

/**
 * Ticket de caja (80 mm). Caja abierta: estado actual, sin cerrarla. Cerrada: comprobante del cierre
 * (se muestra solo al cerrar y desde el arqueo).
 */
export function TicketCajaModal({ turno, onCerrar }: { turno: TurnoCaja; onCerrar: () => void }) {
  const titulo = `${turno.abierta ? 'Ticket de caja' : 'Cierre de caja'} · ${turno.usuario.nombre}`;
  return (
    <Modal abierto tamano="md" icono={turno.abierta ? 'print' : 'lock'} titulo={titulo} onCerrar={onCerrar}
      pie={<button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>}>
      {turno.abierta && (
        <p className="text-muted no-margin-top"><i className="ace-icon fa fa-info-circle blue" aria-hidden="true" /> La caja sigue abierta: el ticket muestra los datos de este momento.</p>
      )}
      <VisorPdf cargar={() => turnosApi.ticket(turno.id)} nombreArchivo={`caja_${turno.id}.pdf`} titulo={titulo} className="visor-ticket-caja" />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Ventas del turno del vendedor, para revisar o reimprimir un ticket.
function MisVentasModal({ onCerrar }: { onCerrar: () => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['ventas', 'mias'], queryFn: ventasApi.mias });
  const [ticket, setTicket] = useState<number | null>(null);
  return (
    <Modal abierto tamano="md" icono="list" titulo={ticket ? `Ticket N° ${String(ticket).padStart(6, '0')}` : 'Mis ventas de este turno'} onCerrar={ticket ? () => setTicket(null) : onCerrar}
      pie={
        ticket
          ? <button type="button" className="btn btn-sm btn-default" onClick={() => setTicket(null)}><i className="ace-icon fa fa-arrow-left" aria-hidden="true" /> Volver</button>
          : <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>
      }>
      {ticket ? (
        <TicketVisor ventaId={ticket} />
      ) : isLoading ? (
        <p className="text-muted"><i className="ace-icon fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>
      ) : error ? (
        <AlertaError error={error} compacta />
      ) : !data?.length ? (
        <p className="text-muted">Todavía no hiciste ventas en este turno.</p>
      ) : (
        <div className="table-responsive">
          <table className="table table-condensed table-striped">
            <thead><tr><th>N°</th><th>Hora</th><th className="hidden-xs">Cliente</th><th>Pago</th><th className="text-right">Total</th><th aria-label="Ticket" /></tr></thead>
            <tbody>
              {data.map((v) => (
                <tr key={v.id} className={v.anulada ? 'venta-anulada' : undefined}>
                  <td>{String(v.id).padStart(6, '0')}</td>
                  <td title={formatearFechaHora(v.fecha)}>{new Date(v.fecha).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="hidden-xs">{v.cliente}</td>
                  <td>{v.anulada ? <span className="label label-danger">Anulada</span> : v.metodoPago === 'efectivo' ? 'Efectivo' : v.metodoPago === 'qr' ? 'QR' : 'Mixto'}</td>
                  <td className="text-right">{v.total}</td>
                  <td className="text-center">
                    <Tooltip texto="Ver ticket">
                      <button type="button" className="btn-icono blue" aria-label={`Ticket de la venta ${v.id}`} onClick={() => setTicket(v.id)}>
                        <i className="ace-icon fa fa-print bigger-120" aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
