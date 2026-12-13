import { useState } from 'react';
import { Infobox } from '@/shared/ui/Infobox';
import { Widget } from '@/shared/ui/Widget';
import { SelectBuscador } from '@/shared/ui/SelectBuscador';
import { aCentavos, aMonto } from '@/features/ventas/dinero';
import { hoyISO } from '@/features/productos/fechas';
import { ReportePdfModal } from '@/features/reportes/ReportePdfModal';
import { cajaApi, useArqueo, type CajaArqueo } from './api';
import { useTurnoActual, useTurnosDelDia, type TurnoCaja } from './turnos';
import { AbrirCajaModal, BarraTurno, TicketCajaModal } from './TurnoCaja';
import { useAuth } from '@/features/auth/AuthContext';
import { formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { AlertaError } from '@/shared/ui/AlertaError';
import { CampoFecha } from '@/shared/ui/CampoFecha';
import { Arbol, type NodoArbol } from '@/shared/ui/Arbol';
import { LineasEsqueleto } from '@/shared/ui/Cargando';
import { Tooltip } from '@/shared/ui/Tooltip';
import { InputMonto } from '@/shared/ui/InputMonto';
import type { Arqueo } from './api';

const ayerISO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-CA');
};

// Arqueo de caja del día: cuánto se vendió, cuánto se ganó y cuánto efectivo debe haber en caja.
export function ArqueoPage() {
  const { puede, usuario } = useAuth();
  const esAdmin = !!usuario?.esAdmin;
  // El administrador ve por defecto todo el día; los demás, su caja (la abierta o la última del día).
  const cajaPorDefecto: CajaArqueo = esAdmin ? 'dia' : null;
  const [fecha, setFechaElegida] = useState(hoyISO);
  const [caja, setCaja] = useState<CajaArqueo>(cajaPorDefecto);
  const [usuarioId, setUsuarioId] = useState<number | null>(null);
  const [contado, setContado] = useState('');
  const [verPdf, setVerPdf] = useState(false);
  const { data: a, isFetching, error } = useArqueo(fecha, usuarioId, caja);
  const { data: turnos } = useTurnosDelDia(fecha, true);
  const [ticketTurno, setTicketTurno] = useState<TurnoCaja | null>(null);
  const setFecha = (f: string) => {
    setFechaElegida(f);
    setCaja(cajaPorDefecto);
    setContado('');
  };
  // Con una caja elegida todo es de esa caja; sin caja (solo admin) es el resumen de todas las cajas del día.
  const porCaja = !!a?.caja;
  const opcionesCaja = [
    ...(esAdmin ? [{ id: 0, texto: 'Todo el día (todas las cajas)' }] : []),
    ...(turnos ?? []).map((t) => ({
      id: t.id,
      texto: `Caja N° ${String(t.id).padStart(5, '0')} · ${t.usuario.nombre}`,
      detalle: `${formatearFechaHoraCorta(t.abiertaEn)}${t.abierta ? ' (abierta)' : ' (cerrada)'}`,
    })),
  ];
  const cajaElegida = caja === 'dia' ? 0 : typeof caja === 'number' ? caja : (a?.caja?.id ?? null);
  // Mi propia caja: se puede abrir, ver su ticket y cerrar desde aquí (no solo desde Nueva venta).
  const vendo = puede('nueva_venta');
  const miTurno = useTurnoActual(vendo);
  const [abriendo, setAbriendo] = useState(false);
  const turnosVisibles = (turnos ?? []).filter((t) => !usuarioId || t.usuario.id === usuarioId);

  const contadoCentavos = aCentavos(contado);
  const esperado = a ? aCentavos(a.efectivoEnCaja) ?? 0 : 0;
  const diferencia = contado.trim() && contadoCentavos !== null ? contadoCentavos - esperado : null;
  const hoy = hoyISO();

  return (
    <>
      <div className="filtros-reporte filtros-arqueo">
        <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Día">
          <button type="button" className={`btn ${fecha === hoy ? 'btn-primary' : 'btn-default'}`} onClick={() => setFecha(hoy)}>Hoy</button>
          <button type="button" className={`btn ${fecha === ayerISO() ? 'btn-primary' : 'btn-default'}`} onClick={() => setFecha(ayerISO())}>Ayer</button>
        </div>
        <CampoFecha tamano="sm" className="fecha-arqueo" ariaLabel="Fecha del arqueo" valor={fecha} max={hoy} permitirVacio={false}
          onCambiar={(v) => v && setFecha(v)} />
        <div className="caja-arqueo">
          <SelectBuscador
            valor={cajaElegida}
            onCambiar={(id) => {
              setCaja(id === null ? cajaPorDefecto : id === 0 ? 'dia' : id);
              setContado('');
            }}
            opciones={opcionesCaja}
            placeholder={esAdmin ? 'Todo el día' : 'Mi caja'}
          />
        </div>
        {esAdmin && !porCaja && (
          <div className="vendedor-arqueo">
            <SelectBuscador
              valor={usuarioId}
              onCambiar={(id) => setUsuarioId(id)}
              opciones={a?.porVendedor.map((v) => ({ id: v.id, texto: v.nombre, detalle: `${v.ventas} ventas` }))}
              placeholder="Todos los vendedores"
              limpiable
            />
          </div>
        )}
        {isFetching && <i className="fa fa-spinner fa-spin text-muted" aria-hidden="true" />}
        <button type="button" className="btn btn-sm btn-primary boton-derecha" onClick={() => setVerPdf(true)} disabled={!a}>
          <i className="ace-icon fa fa-print" aria-hidden="true" /> Imprimir arqueo
        </button>
      </div>

      {vendo && miTurno.isSuccess && (
        miTurno.data ? (
          <BarraTurno turno={miTurno.data} onCerrada={setTicketTurno} />
        ) : (
          <div className="barra-turno barra-turno-cerrada">
            <span><i className="ace-icon fa fa-lock red" aria-hidden="true" /> No tienes una caja abierta</span>
            <span className="barra-turno-acciones">
              <button type="button" className="btn btn-minier btn-white btn-success" onClick={() => setAbriendo(true)}>
                <i className="ace-icon fa fa-unlock" aria-hidden="true" /> Abrir caja
              </button>
            </span>
          </div>
        )
      )}

      {error && <AlertaError error={error} />}

      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={a && `Bs ${a.total}`} titulo="Total vendido" ayuda="Ventas del día (productos y servicios)." />
        <Infobox color="blue2" icono="line-chart" valor={a && `Bs ${a.ganancia}`} titulo={a ? `Ganancia (${a.margen} %)` : 'Ganancia'} ayuda="Ganancia solo de productos (sin servicios)." />
        <Infobox color="orange" icono="plus-circle" valor={a && `Bs ${a.otrosIngresos.total}`} titulo={a?.otrosIngresos.cantidad ? `Otros ingresos (${a.otrosIngresos.cantidad})` : 'Otros ingresos'} ayuda="Dinero que entró sin ser una venta." />
        <Infobox color="red" icono="credit-card" valor={a && `Bs ${a.gastos.total}`} titulo={a?.gastos.cantidad ? `Gastos (${a.gastos.cantidad})` : 'Gastos'} ayuda="Pagos registrados hoy." />
        <Infobox color="green" icono="inbox" valor={a && `Bs ${a.efectivoEnCaja}`}
          titulo={porCaja ? 'Efectivo en caja' : 'Efectivo del día (todas las cajas)'}
          ayuda={porCaja ? 'Lo que debe haber en el cajón de esta caja.' : 'Suma de lo que debía haber en cada caja del día (no es lo que hay ahora en el cajón).'} />
        <Infobox color="purple" icono="qrcode" valor={a && `Bs ${a.qr}`} titulo="Cobrado por QR" ayuda="Ventas cobradas por QR." />
        <Infobox color="pink" icono="stethoscope" valor={a && `Bs ${a.servicios}`} titulo="Servicios" ayuda="Cobrado por servicios (no entra en ganancia)." />
        <Infobox color="blue" icono="shopping-cart" valor={a?.ventas} titulo="Ventas" ayuda="Cantidad de ventas del día." />
        <Infobox color="red" icono="ban" valor={a?.anuladas.cantidad} titulo={a?.anuladas.cantidad ? `Anuladas · Bs ${a.anuladas.total}` : 'Anuladas'} ayuda="Ventas anuladas (no suman)." />
      </div>

      {a && a.lineasSinCosto > 0 && (
        <div className="alert alert-warning alerta-compacta">
          <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> {a.lineasSinCosto} producto(s) vendido(s) no tienen precio de compra:
          la ganancia real es menor a la mostrada. Carga el costo en el producto o en una compra.
        </div>
      )}

      <div className="row">
        <div className="col-md-7">
          <Widget titulo="Ingresos y egresos que afectan el arqueo" icono="sitemap" sinRelleno>
            {a ? <Arbol nodos={arbolArqueo(a)} /> : <div className="padding-8"><LineasEsqueleto lineas={8} /></div>}
          </Widget>
        </div>
        <div className="col-md-5">
          <Widget titulo="Conteo de efectivo" icono="calculator" sinRelleno>
            {a && !porCaja ? (
              <div className="vs-sistema">
                <p className="text-muted vs-elegir-caja">
                  <i className="ace-icon fa fa-hand-o-up" aria-hidden="true" /> Elige una caja arriba para contar su efectivo: el resumen del día junta varias cajas y no sirve para cuadrar el cajón.
                </p>
                <div className="vs-fila vs-cuentas text-muted">
                  <span>QR que debe haber en la cuenta (referencia)</span>
                  <span>Bs {a.qrEnCuenta}</span>
                </div>
              </div>
            ) : (
            <div className="vs-sistema">
              <h5>EFECTIVO <span className="vs">vs</span> SISTEMA</h5>
              <div className="vs-fila"><span>Efectivo en sistema (con el fondo)</span><strong>Bs {a?.efectivoEnCaja ?? '…'}</strong></div>
              <div className="vs-fila">
                <label htmlFor="contado" className="no-margin"><span>Efectivo contado en caja</span></label>
                <div className={`input-group input-group-sm${contado.trim() && contadoCentavos === null ? ' has-error' : ''}`}>
                  <span className="input-group-addon">Bs</span>
                  <InputMonto id="contado" className="form-control text-right" placeholder="0.00" value={contado} onChange={(e) => setContado(e.target.value)} />
                </div>
              </div>
              <div className={`vs-fila vs-diferencia ${diferencia === null ? '' : diferencia === 0 ? 'cuadra' : diferencia > 0 ? 'sobra' : 'falta'}`}>
                <span>{diferencia === null ? 'Diferencia' : diferencia === 0 ? 'La caja cuadra' : diferencia > 0 ? 'Sobrante' : 'Faltante'}</span>
                <strong>{diferencia === null ? '—' : `Bs ${aMonto(Math.abs(diferencia))}`}</strong>
              </div>
              {a && (
                <div className="vs-fila vs-cuentas text-muted">
                  <span>QR que debe haber en la cuenta (referencia)</span>
                  <span>Bs {a.qrEnCuenta}</span>
                </div>
              )}
              <small className="text-muted">Cuenta los billetes y monedas del cajón, incluido el fondo de cambio. Si contaste, el resultado sale en el PDF.</small>
            </div>
            )}
          </Widget>
        </div>
      </div>

      <div className="row">
        <div className="col-md-7">
          <Widget titulo="Ventas y ganancia" icono="line-chart" sinRelleno>
            <table className="table table-condensed tabla-arqueo">
              <tbody>
                <tr><td>Productos vendidos ({a?.unidades ?? 0} unidades)</td><td className="text-right">{a?.productos}</td></tr>
                <tr><td>Costo de los productos</td><td className="text-right text-muted">{a && (a.costo === '0.00' ? '0.00' : `-${a.costo}`)}</td></tr>
                <tr className="fila-subtotal"><td>Ganancia (solo productos)</td><td className="text-right">{a?.gananciaProductos}</td></tr>
                <tr><td className="text-muted">Servicios (no cuentan en la ganancia)</td><td className="text-right text-muted">{a?.servicios}</td></tr>
                <tr><td className="text-muted">Descuentos otorgados (ya restados)</td><td className="text-right text-muted">{a?.descuentos}</td></tr>
              </tbody>
              <tfoot>
                <tr className={a?.gastos.cantidad ? 'fila-subtotal' : 'fila-total'}><td>Ganancia</td><td className="text-right">Bs {a?.ganancia}</td></tr>
                {a && a.gastos.cantidad > 0 && (
                  <>
                    {a.gastos.porCategoria.map((c) => (
                      <tr key={c.nombre}><td className="text-muted">Gasto: {c.nombre} ({c.cantidad})</td><td className="text-right text-danger">-{c.total}</td></tr>
                    ))}
                    <tr className="fila-total"><td>Ganancia neta (después de gastos)</td><td className="text-right">Bs {a.gananciaNeta}</td></tr>
                  </>
                )}
              </tfoot>
            </table>
            {a && a.compras.cantidad > 0 && (
              <p className="nota-arqueo text-muted">
                <i className="ace-icon fa fa-truck" aria-hidden="true" /> Compras del día: {a.compras.cantidad} por Bs {a.compras.total} (informativo).
              </p>
            )}
          </Widget>
        </div>
        <div className="col-md-5">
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

      {!usuarioId && (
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
      )}

      <Widget titulo="Aperturas y cierres de caja" icono="lock" sinRelleno>
        {turnosVisibles.length ? (
          <div className="table-responsive">
            <table className="table table-condensed table-striped tabla-arqueo">
              <thead>
                <tr>
                  <th>Vendedor</th><th>Abrió</th><th>Cerró</th><th className="text-right hidden-xs">Fondo</th><th className="text-right hidden-xs">Ventas</th>
                  <th className="text-right">Esperado</th><th className="text-right">Contado</th><th className="text-right">Diferencia</th><th aria-label="Ticket" />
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
                        <Tooltip texto={t.abierta ? 'Ticket de caja (datos actuales, sin cerrar)' : 'Ticket del cierre de caja'}>
                          <button type="button" className="btn-icono blue"
                            aria-label={`Ticket de la caja de ${t.usuario.nombre}`} onClick={() => setTicketTurno(t)}>
                            <i className="ace-icon fa fa-print bigger-120" aria-hidden="true" />
                          </button>
                        </Tooltip>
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

      {ticketTurno && <TicketCajaModal turno={ticketTurno} onCerrar={() => setTicketTurno(null)} />}
      {abriendo && <AbrirCajaModal onCerrar={() => setAbriendo(false)} />}
      {verPdf && (
        <ReportePdfModal
          titulo="Arqueo de caja"
          nombreArchivo={`arqueo_${fecha}.pdf`}
          cargar={() => cajaApi.arqueoPdf(fecha, usuarioId, caja, porCaja && contadoCentavos !== null && contado.trim() ? aMonto(contadoCentavos) : undefined)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}

/** Árbol de ingresos y egresos del día (fondo, ventas, gastos y saldo). */
function arbolArqueo(a: Arqueo): NodoArbol[] {
  const r = a.resumen;
  const g = r.egresos.gastos;
  const hoja = (id: string, etiqueta: string, valor: string, icono: string): NodoArbol => ({ id, etiqueta, valor, icono });
  return [
    {
      id: 'ingresos',
      etiqueta: 'Ingresos',
      valor: r.ingresos.total,
      tono: 'titulo',
      hijos: [
        {
          ...hoja('fondo', `Fondo inicial en caja${r.ingresos.fondo.cajas > 1 ? ` (${r.ingresos.fondo.cajas} cajas)` : ''}`, r.ingresos.fondo.total, 'inbox'),
          ayuda: 'Cambio con el que se abrió la caja y saldo de la cuenta QR al abrir.',
          hijos: [hoja('f-efectivo', 'Efectivo', r.ingresos.fondo.efectivo, 'money'), hoja('f-qr', 'Saldo cuenta QR', r.ingresos.fondo.qr, 'qrcode')],
        },
        {
          id: 'ventas',
          etiqueta: `Ventas (${a.ventas})`,
          valor: r.ingresos.ventas.total,
          hijos: [
            hoja('v-efectivo', 'Efectivo', r.ingresos.ventas.efectivo, 'money'),
            hoja('v-qr', 'QR', r.ingresos.ventas.qr, 'qrcode'),
            {
              id: 'v-tipo',
              etiqueta: 'Por tipo',
              plegado: true,
              hijos: [hoja('v-productos', 'Productos', r.ingresos.ventas.productos, 'medkit'), hoja('v-servicios', 'Servicios', r.ingresos.ventas.servicios, 'stethoscope')],
            },
          ],
        },
        ...(Number(r.ingresos.otros.total)
          ? [
              {
                id: 'otros',
                etiqueta: `Otros ingresos (${a.otrosIngresos.cantidad})`,
                valor: r.ingresos.otros.total,
                hijos: [
                  { ...hoja('o-efectivo', 'Efectivo (a la caja)', r.ingresos.otros.efectivo, 'money'), ayuda: 'Entró al cajón.' },
                  hoja('o-qr', 'QR', r.ingresos.otros.qr, 'qrcode'),
                ],
              },
            ]
          : []),
        { ...hoja('descuentos', 'Descuentos otorgados (referencia)', r.ingresos.descuentos, 'tag'), tono: 'referencia', ayuda: 'Ya descontados de las ventas.' },
      ],
    },
    {
      id: 'egresos',
      etiqueta: 'Egresos',
      valor: r.egresos.total,
      tono: 'titulo',
      hijos: [
        {
          id: 'gastos',
          etiqueta: `Gastos (${a.gastos.cantidad})`,
          valor: g.total,
          hijos: [
            { ...hoja('g-efectivo', 'Efectivo (de la caja)', g.efectivo, 'money'), ayuda: 'Salió del cajón.' },
            hoja('g-qr', 'QR', g.qr, 'qrcode'),
            ...(a.gastos.porCategoria.length
              ? [{ id: 'g-categorias', etiqueta: 'Por categoría', plegado: true, hijos: a.gastos.porCategoria.map((c) => hoja(`g-${c.nombre}`, `${c.nombre} (${c.cantidad})`, c.total, 'folder-open-o')) }]
              : []),
          ],
        },
        ...(r.egresos.compras.cantidad
          ? [{
              ...hoja('compras-caja', `Compras pagadas de la caja (${r.egresos.compras.cantidad})`, r.egresos.compras.total, 'truck'),
              ayuda: 'Pagos a proveedores con "Descontar de caja".',
              hijos: [
                { ...hoja('c-efectivo', 'Efectivo (de la caja)', r.egresos.compras.efectivo, 'money'), ayuda: 'Salió del cajón.' },
                hoja('c-qr', 'QR', r.egresos.compras.qr, 'qrcode'),
              ],
            }]
          : []),
        ...(a.compras.cantidad && !a.caja
          ? [{
              ...hoja('compras', `Compras de mercadería (${a.compras.cantidad})`, a.compras.total, 'truck'),
              tono: 'referencia' as const,
              ayuda: r.egresos.compras.cantidad ? 'Solo referencia: todo lo comprado hoy. Lo pagado con la caja ya está arriba.' : 'Solo referencia: no sale de la caja.',
            }]
          : []),
      ],
    },
    {
      id: 'saldo',
      etiqueta: 'Saldo neto',
      valor: r.saldo.total,
      tono: 'titulo',
      hijos: [
        { ...hoja('s-efectivo', 'Efectivo (debe haber en el cajón)', r.saldo.efectivo, 'inbox'), tono: 'total' },
        { ...hoja('s-cuentas', 'QR (debe haber en la cuenta)', r.saldo.cuentas, 'qrcode'), ayuda: 'Referencia: el dueño puede retirar de la cuenta cuando quiera.', tono: Number(r.saldo.cuentas) < 0 ? 'negativo' : undefined },
      ],
    },
  ];
}
