import { useState } from 'react';
import { Infobox } from '@/shared/ui/Infobox';
import { Widget } from '@/shared/ui/Widget';
import { SelectBuscador } from '@/shared/ui/SelectBuscador';
import { mensajeDeError } from '@/shared/lib/errores';
import { aCentavos, aMonto } from '@/features/ventas/dinero';
import { hoyISO } from '@/features/productos/fechas';
import { ReportePdfModal } from '@/features/reportes/ReportePdfModal';
import { cajaApi, useArqueo } from './api';
import { useTurnosDelDia, type TurnoCaja } from './turnos';
import { CierrePdfModal } from './TurnoCaja';
import { formatearFechaHoraCorta } from '@/features/ventas/fechas';

const ayerISO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-CA');
};

// Arqueo de caja del día: cuánto se vendió, cuánto se ganó y cuánto efectivo debe haber en caja.
export function ArqueoPage() {
  const [fecha, setFecha] = useState(hoyISO);
  const [usuarioId, setUsuarioId] = useState<number | null>(null);
  const [contado, setContado] = useState('');
  const [verPdf, setVerPdf] = useState(false);
  const { data: a, isFetching, error } = useArqueo(fecha, usuarioId);
  const { data: turnos } = useTurnosDelDia(fecha, true);
  const [pdfTurno, setPdfTurno] = useState<TurnoCaja | null>(null);
  const turnosVisibles = (turnos ?? []).filter((t) => !usuarioId || t.usuario.id === usuarioId);

  const contadoCentavos = aCentavos(contado);
  const esperado = a ? aCentavos(a.efectivo) ?? 0 : 0;
  const diferencia = contado.trim() && contadoCentavos !== null ? contadoCentavos - esperado : null;
  const hoy = hoyISO();

  return (
    <>
      <div className="filtros-reporte filtros-arqueo">
        <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Día">
          <button type="button" className={`btn ${fecha === hoy ? 'btn-primary' : 'btn-default'}`} onClick={() => setFecha(hoy)}>Hoy</button>
          <button type="button" className={`btn ${fecha === ayerISO() ? 'btn-primary' : 'btn-default'}`} onClick={() => setFecha(ayerISO())}>Ayer</button>
        </div>
        <input type="date" className="form-control input-sm fecha-arqueo" aria-label="Fecha del arqueo" value={fecha} max={hoy}
          onChange={(e) => e.target.value && setFecha(e.target.value)} />
        <div className="vendedor-arqueo">
          <SelectBuscador
            valor={usuarioId}
            onCambiar={(id) => setUsuarioId(id)}
            opciones={a?.porVendedor.map((v) => ({ id: v.id, texto: v.nombre, detalle: `${v.ventas} ventas` }))}
            placeholder="Todos los vendedores"
            limpiable
          />
        </div>
        {isFetching && <i className="fa fa-spinner fa-spin text-muted" aria-hidden="true" />}
        <button type="button" className="btn btn-sm btn-primary boton-derecha" onClick={() => setVerPdf(true)} disabled={!a}>
          <i className="ace-icon fa fa-print" aria-hidden="true" /> Imprimir arqueo
        </button>
      </div>

      {error && <div className="alert alert-danger">{mensajeDeError(error)}</div>}

      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={a && `Bs ${a.total}`} titulo="Total vendido" />
        <Infobox color="blue2" icono="line-chart" valor={a && `Bs ${a.ganancia}`} titulo={a ? `Ganancia (${a.margen} %)` : 'Ganancia'} />
        <Infobox color="green" icono="inbox" valor={a && `Bs ${a.efectivo}`} titulo="Efectivo en caja" />
        <Infobox color="purple" icono="qrcode" valor={a && `Bs ${a.qr}`} titulo="Cobrado por QR" />
        <Infobox color="pink" icono="stethoscope" valor={a && `Bs ${a.servicios}`} titulo="Servicios" />
        <Infobox color="blue" icono="shopping-cart" valor={a?.ventas} titulo="Ventas" />
        <Infobox color="red" icono="ban" valor={a?.anuladas.cantidad} titulo={a?.anuladas.cantidad ? `Anuladas · Bs ${a.anuladas.total}` : 'Anuladas'} />
      </div>

      {a && a.lineasSinCosto > 0 && (
        <div className="alert alert-warning alerta-compacta">
          <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> {a.lineasSinCosto} producto(s) vendido(s) salieron de lotes
          <strong> sin costo cargado</strong>: la ganancia real es menor a la mostrada. Carga el costo en las compras.
        </div>
      )}

      <div className="row">
        <div className="col-md-5">
          <Widget titulo="Conteo de efectivo" icono="calculator">
            <div className="conteo-efectivo">
              <div className="conteo-fila"><span>Efectivo esperado en caja</span><strong>Bs {a?.efectivo ?? '…'}</strong></div>
              <div className={`form-group form-group-sm${contado.trim() && contadoCentavos === null ? ' has-error' : ''}`}>
                <label htmlFor="contado">Efectivo contado</label>
                <div className="input-group">
                  <span className="input-group-addon">Bs</span>
                  <input id="contado" className="form-control text-right" inputMode="decimal" placeholder="0.00" value={contado} onChange={(e) => setContado(e.target.value)} />
                </div>
              </div>
              {diferencia !== null && (
                <div className={`conteo-resultado ${diferencia === 0 ? 'cuadra' : diferencia > 0 ? 'sobra' : 'falta'}`}>
                  <span>{diferencia === 0 ? 'La caja cuadra' : diferencia > 0 ? 'Sobrante' : 'Faltante'}</span>
                  <strong>Bs {aMonto(Math.abs(diferencia))}</strong>
                </div>
              )}
              <small className="text-muted">El efectivo esperado ya descuenta el cambio entregado. Si contaste, el monto sale en el PDF.</small>
            </div>
          </Widget>
        </div>
        <div className="col-md-7">
          <Widget titulo="Ventas y ganancia" icono="line-chart" sinRelleno>
            <table className="table table-condensed tabla-arqueo">
              <tbody>
                <tr><td>Productos vendidos ({a?.unidades ?? 0} unidades)</td><td className="text-right">{a?.productos}</td></tr>
                <tr><td>Costo de los productos</td><td className="text-right text-muted">{a && (a.costo === '0.00' ? '0.00' : `-${a.costo}`)}</td></tr>
                <tr className="fila-subtotal"><td>Ganancia en productos</td><td className="text-right">{a?.gananciaProductos}</td></tr>
                <tr><td>Servicios</td><td className="text-right">{a?.servicios}</td></tr>
                <tr><td className="text-muted">Descuentos otorgados (ya restados)</td><td className="text-right text-muted">{a?.descuentos}</td></tr>
              </tbody>
              <tfoot>
                <tr className="fila-total"><td>Ganancia total</td><td className="text-right">Bs {a?.ganancia}</td></tr>
              </tfoot>
            </table>
            {a && a.compras.cantidad > 0 && (
              <p className="nota-arqueo text-muted">
                <i className="ace-icon fa fa-truck" aria-hidden="true" /> Compras del día: {a.compras.cantidad} por Bs {a.compras.total} (informativo).
              </p>
            )}
          </Widget>
        </div>
      </div>

      <div className="row">
        {!usuarioId && (
          <div className="col-md-7">
            <Widget titulo="Por vendedor" icono="user" sinRelleno>
              {a?.porVendedor.length ? (
                <table className="table table-condensed table-striped tabla-arqueo">
                  <thead><tr><th>Vendedor</th><th className="text-right">Ventas</th><th className="text-right hidden-xs">Efectivo</th><th className="text-right hidden-xs">QR</th><th className="text-right">Total</th></tr></thead>
                  <tbody>
                    {a.porVendedor.map((v) => (
                      <tr key={v.id}>
                        <td><button type="button" className="btn-enlace" onClick={() => setUsuarioId(v.id)}>{v.nombre}</button></td>
                        <td className="text-right">{v.ventas}</td>
                        <td className="text-right hidden-xs">{v.efectivo}</td>
                        <td className="text-right hidden-xs">{v.qr}</td>
                        <td className="text-right"><strong>{v.total}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="padding-8 text-muted">No hubo ventas este día.</p>
              )}
            </Widget>
          </div>
        )}
        <div className={usuarioId ? 'col-md-12' : 'col-md-5'}>
          <Widget titulo="Servicios" icono="stethoscope" sinRelleno>
            {a?.porServicio.length ? (
              <table className="table table-condensed table-striped tabla-arqueo">
                <thead><tr><th>Servicio</th><th className="text-right">Cant.</th><th className="text-right">Total</th></tr></thead>
                <tbody>
                  {a.porServicio.map((s) => (
                    <tr key={s.nombre}><td>{s.nombre}</td><td className="text-right">{s.cantidad}</td><td className="text-right">{s.total}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="padding-8 text-muted">No se cobraron servicios este día.</p>
            )}
          </Widget>
        </div>
      </div>

      <Widget titulo="Aperturas y cierres de caja" icono="lock" sinRelleno>
        {turnosVisibles.length ? (
          <div className="table-responsive">
            <table className="table table-condensed table-striped tabla-arqueo">
              <thead>
                <tr>
                  <th>Vendedor</th><th>Abrió</th><th>Cerró</th><th className="text-right hidden-xs">Fondo</th><th className="text-right hidden-xs">Ventas</th>
                  <th className="text-right">Esperado</th><th className="text-right">Contado</th><th className="text-right">Diferencia</th><th aria-label="PDF" />
                </tr>
              </thead>
              <tbody>
                {turnosVisibles.map((t) => {
                  const dif = t.diferencia === null ? null : Number(t.diferencia);
                  return (
                    <tr key={t.id}>
                      <td>{t.usuario.nombre}</td>
                      <td>{formatearFechaHoraCorta(t.abiertaEn)}</td>
                      <td>{t.cerradaEn ? formatearFechaHoraCorta(t.cerradaEn) : <span className="label label-success">Abierta</span>}</td>
                      <td className="text-right hidden-xs">{t.montoInicial}</td>
                      <td className="text-right hidden-xs">{t.ventas}</td>
                      <td className="text-right">{t.esperado}</td>
                      <td className="text-right">{t.contado ?? '—'}</td>
                      <td className={`text-right ${dif === null ? '' : dif === 0 ? 'green' : dif > 0 ? 'blue' : 'red'}`} title={t.observacion || undefined}>
                        {dif === null ? '—' : dif === 0 ? 'Cuadra' : <strong>{dif > 0 ? '+' : ''}{t.diferencia}</strong>}
                        {t.observacion && <> <i className="ace-icon fa fa-comment-o light-grey" title={t.observacion} aria-hidden="true" /></>}
                      </td>
                      <td className="text-center">
                        {t.cerradaEn && (
                          <button type="button" className="btn-icono red" title="Comprobante de cierre (PDF)" aria-label={`PDF del cierre de ${t.usuario.nombre}`} onClick={() => setPdfTurno(t)}>
                            <i className="ace-icon fa fa-file-pdf-o bigger-120" aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="padding-8 text-muted">No se abrieron cajas este día.</p>
        )}
      </Widget>

      {pdfTurno && <CierrePdfModal turno={pdfTurno} onCerrar={() => setPdfTurno(null)} />}
      {verPdf && (
        <ReportePdfModal
          titulo="Arqueo de caja"
          nombreArchivo={`arqueo_${fecha}.pdf`}
          cargar={() => cajaApi.arqueoPdf(fecha, usuarioId, contadoCentavos !== null && contado.trim() ? aMonto(contadoCentavos) : undefined)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}
