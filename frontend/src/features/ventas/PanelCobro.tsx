import { InputMonto } from '@/shared/ui/InputMonto';
import { repartirPago, type Totales } from './carrito';
import { aCentavos, aMonto } from './dinero';
import { SelectorCliente } from './SelectorCliente';
import type { ClienteVenta, MetodoPago } from './types';

interface Props {
  totales: Totales;
  cliente: ClienteVenta;
  onCambiarCliente: (c: ClienteVenta) => void;
  metodo: MetodoPago;
  onCambiarMetodo: (m: MetodoPago) => void;
  /** Monto por QR en pago mixto (texto del input). */
  montoQr: string;
  onCambiarQr: (texto: string) => void;
  recibido: string;
  onCambiarRecibido: (texto: string) => void;
  cobrando: boolean;
  onCobrar: () => void;
  hayLineas: boolean;
}

/** Billetes bolivianos más comunes para cobrar con un clic. */
const BILLETES = [10, 20, 50, 100, 200];

const METODOS: { id: MetodoPago; texto: string; icono: string }[] = [
  { id: 'efectivo', texto: 'Efectivo', icono: 'money' },
  { id: 'qr', texto: 'QR', icono: 'qrcode' },
  { id: 'mixto', texto: 'Mixto', icono: 'exchange' },
];

export function PanelCobro(props: Props) {
  const { totales, recibido, metodo } = props;
  const reparto = repartirPago(totales.total, metodo, props.montoQr);
  const conEfectivo = reparto.efectivo > 0 && metodo !== 'qr';
  const recibidoCentavos = aCentavos(recibido);
  const recibidoValido = recibido.trim() === '' || recibidoCentavos !== null;
  const falta = conEfectivo && recibido.trim() !== '' && recibidoCentavos !== null && recibidoCentavos < reparto.efectivo;
  const cambio = conEfectivo && recibido.trim() !== '' && recibidoCentavos !== null && !falta ? recibidoCentavos - reparto.efectivo : null;
  const puedeCobrar =
    props.hayLineas && !totales.hayErrores && reparto.error === null && (!conEfectivo || (recibidoValido && !falta)) && !props.cobrando;
  // Billetes que alcanzan para pagar la parte en efectivo (hasta 3 opciones).
  const sugeridos = BILLETES.filter((b) => b * 100 >= reparto.efectivo).slice(0, 3);

  return (
    <div className="panel-cobro">
      <div className="cobro-seccion">
        <span className="cobro-etiqueta">Cliente</span>
        <SelectorCliente cliente={props.cliente} onCambiar={props.onCambiarCliente} />
      </div>

      <dl className="cobro-resumen">
        <div><dt>Productos</dt><dd>{totales.unidades} unid.</dd></div>
        {totales.servicios > 0 && <div><dt>Servicios</dt><dd>Bs {aMonto(totales.servicios)}</dd></div>}
        <div><dt>Subtotal</dt><dd>Bs {aMonto(totales.subtotal)}</dd></div>
        {totales.descuentos > 0 && <div className="descuento"><dt>Descuentos</dt><dd>- Bs {aMonto(totales.descuentos)}</dd></div>}
      </dl>

      <div className="cobro-total">
        <span>Total a cobrar</span>
        <strong>Bs {aMonto(totales.total)}</strong>
      </div>

      <div className="cobro-seccion">
        <span className="cobro-etiqueta">Forma de pago</span>
        <div className="btn-group btn-group-sm btn-group-justified metodo-pago" role="group" aria-label="Forma de pago">
          {METODOS.map((m) => (
            <div className="btn-group" key={m.id} role="group">
              <button type="button" className={`btn ${metodo === m.id ? 'btn-primary' : 'btn-default'}`} aria-pressed={metodo === m.id}
                onClick={() => props.onCambiarMetodo(m.id)}>
                <i className={`ace-icon fa fa-${m.icono}`} aria-hidden="true" /> {m.texto}
              </button>
            </div>
          ))}
        </div>
      </div>

      {metodo === 'mixto' && (
        <div className={`cobro-seccion${reparto.error && props.montoQr.trim() ? ' has-error' : ''}`}>
          <label htmlFor="monto-qr" className="cobro-etiqueta">Monto pagado por QR</label>
          <div className="input-group">
            <span className="input-group-addon">Bs</span>
            <InputMonto id="monto-qr" className="form-control text-right" placeholder="0.00"
              value={props.montoQr} onChange={(e) => props.onCambiarQr(e.target.value)} disabled={!props.hayLineas} />
          </div>
          {reparto.error && props.montoQr.trim() ? (
            <small className="help-block">{reparto.error}</small>
          ) : (
            reparto.error === null && (
              <div className="cobro-reparto" aria-live="polite">
                <div className="cobro-reparto-item cobro-reparto-qr">
                  <span><i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Por QR</span>
                  <strong>Bs {aMonto(reparto.qr)}</strong>
                </div>
                <div className="cobro-reparto-item cobro-reparto-efectivo">
                  <span><i className="ace-icon fa fa-money" aria-hidden="true" /> En efectivo</span>
                  <strong>Bs {aMonto(reparto.efectivo)}</strong>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {metodo === 'qr' && props.hayLineas && (
        <div className="alert alert-info alerta-compacta cobro-qr">
          <i className="ace-icon fa fa-qrcode" aria-hidden="true" /> Cobra <strong>Bs {aMonto(totales.total)}</strong> por QR y confirma el pago antes de registrar.
        </div>
      )}

      {conEfectivo && (
        <div className={`cobro-seccion${!recibidoValido || falta ? ' has-error' : ''}`}>
          <label htmlFor="recibido" className="cobro-etiqueta">Efectivo recibido (opcional)</label>
          <div className="input-group">
            <span className="input-group-addon">Bs</span>
            <InputMonto id="recibido" className="form-control input-lg text-right" placeholder="0.00"
              value={recibido} onChange={(e) => props.onCambiarRecibido(e.target.value)} disabled={!props.hayLineas} />
          </div>
          {props.hayLineas && (
            <div className="billetes">
              <button type="button" className="btn btn-xs btn-default" onClick={() => props.onCambiarRecibido(aMonto(reparto.efectivo))}>Exacto</button>
              {sugeridos.map((b) => (
                <button key={b} type="button" className="btn btn-xs btn-default" onClick={() => props.onCambiarRecibido(String(b))}>{b}</button>
              ))}
            </div>
          )}
          {!recibidoValido && <small className="help-block">Monto no válido</small>}
          {falta && recibidoCentavos !== null && <small className="help-block">Faltan Bs {aMonto(reparto.efectivo - recibidoCentavos)}</small>}
        </div>
      )}

      {cambio !== null && (
        <div className="cobro-cambio">
          <span>Cambio</span>
          <strong>Bs {aMonto(cambio)}</strong>
        </div>
      )}

      <button type="button" className="btn btn-primary btn-block btn-cobrar" disabled={!puedeCobrar} onClick={props.onCobrar}>
        {props.cobrando ? (
          <><i className="ace-icon fa fa-spinner fa-spin" aria-hidden="true" /> Registrando…</>
        ) : (
          <><i className="ace-icon fa fa-check" aria-hidden="true" /> Cobrar <kbd>F9</kbd></>
        )}
      </button>
    </div>
  );
}
