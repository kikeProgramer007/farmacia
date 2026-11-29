import { useState, type ReactNode } from 'react';
import { mensajeDeError } from '@/shared/lib/errores';
import { descargarCsv } from '@/shared/lib/csv';
import { BarraDato } from '@/shared/ui/BarraDato';
import { GraficoColumnas } from '@/shared/ui/GraficoColumnas';
import { Infobox } from '@/shared/ui/Infobox';
import { Widget } from '@/shared/ui/Widget';
import { useReporteVentas } from './hooks';
import { reportesApi } from './api';
import { ReportePdfModal } from './ReportePdfModal';
import { diaCorto, diaLargo, fechasDe, NOMBRES_PERIODO, type Periodo } from './periodos';

export function ReporteVentas() {
  const [periodo, setPeriodo] = useState<Periodo>('7dias');
  const [rango, setRango] = useState(() => fechasDe('7dias'));
  const [verTabla, setVerTabla] = useState(false);
  const [verPdf, setVerPdf] = useState(false);
  const { desde, hasta } = periodo === 'rango' ? rango : fechasDe(periodo);
  const { data, isLoading, isFetching, error } = useReporteVentas(desde, hasta);
  const sufijo = `${desde}_a_${hasta}`;

  const filtros = (
    <div className="filtros-reporte">
      <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Período">
        {(Object.keys(NOMBRES_PERIODO) as Periodo[]).map((p) => (
          <button key={p} type="button" className={`btn ${periodo === p ? 'btn-primary' : 'btn-default'}`} aria-pressed={periodo === p}
            onClick={() => { if (p === 'rango') setRango({ desde, hasta }); setPeriodo(p); }}>
            {NOMBRES_PERIODO[p]}
          </button>
        ))}
      </div>
      {periodo === 'rango' && (
        <div className="filtro-rango">
          <label>Desde <input type="date" className="form-control input-sm" value={rango.desde} max={rango.hasta} onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))} /></label>
          <label>Hasta <input type="date" className="form-control input-sm" value={rango.hasta} min={rango.desde} onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))} /></label>
        </div>
      )}
      <span className="periodo-texto">
        {desde === hasta ? diaLargo(desde) : `${diaLargo(desde)} — ${diaLargo(hasta)}`}
        {isFetching && <i className="fa fa-spinner fa-spin margin-left-5" aria-hidden="true" />}
      </span>
      <button type="button" className="btn btn-sm btn-primary" onClick={() => setVerPdf(true)}>
        <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> Reporte PDF
      </button>
    </div>
  );

  if (error) return <>{filtros}<div className="alert alert-danger">{mensajeDeError(error)}</div></>;

  const r = data?.resumen;
  const maxProducto = Math.max(0, ...(data?.productos.map((p) => p.totalCentavos) ?? []));
  const maxVendedor = Math.max(0, ...(data?.vendedores.map((v) => v.totalCentavos) ?? []));

  return (
    <>
      {filtros}

      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={r && `Bs ${r.total}`} titulo="Total vendido" />
        <Infobox color="blue" icono="shopping-cart" valor={r?.ventas} titulo="Ventas" />
        <Infobox color="blue" icono="ticket" valor={r && `Bs ${r.ticketPromedio}`} titulo="Ticket promedio" />
        <Infobox color="brown" icono="cubes" valor={r?.unidades} titulo="Unidades vendidas" />
        <Infobox color="orange" icono="tag" valor={r && `Bs ${r.descuentos}`} titulo="Descuentos" />
      </div>

      <Widget
        titulo="Ventas por día (Bs)"
        icono="bar-chart"
        sinRelleno
        acciones={
          <>
            <button type="button" className="btn-enlace" onClick={() => setVerTabla((v) => !v)}>
              <i className={`ace-icon fa fa-${verTabla ? 'bar-chart' : 'table'}`} aria-hidden="true" /> {verTabla ? 'Ver gráfico' : 'Ver tabla'}
            </button>
            <button type="button" className="btn-enlace" disabled={!data}
              onClick={() => data && descargarCsv(`ventas_por_dia_${sufijo}`, ['Fecha', 'Ventas', 'Total (Bs)'], data.porDia.map((d) => [diaLargo(d.fecha), d.ventas, d.total]))}>
              <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
            </button>
          </>
        }
      >
        {isLoading || !data ? (
          <p className="padding-8 text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Calculando…</p>
        ) : verTabla ? (
          <div className="tabla-scroll">
            <table className="table table-condensed">
              <thead><tr><th>Fecha</th><th className="text-right">Ventas</th><th className="text-right">Total (Bs)</th></tr></thead>
              <tbody>{data.porDia.map((d) => <tr key={d.fecha}><td>{diaLargo(d.fecha)}</td><td className="text-right">{d.ventas}</td><td className="text-right">{d.total}</td></tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div className="padding-grafico">
            <GraficoColumnas
              descripcion={`Ventas por día del ${diaLargo(desde)} al ${diaLargo(hasta)}`}
              formatoEje={(v) => (v >= 10_000 * 100 ? `${Math.round(v / 100_000)}K` : String(Math.round(v / 100)))}
              datos={data.porDia.map((d) => ({
                clave: d.fecha,
                etiqueta: diaCorto(d.fecha),
                valor: d.totalCentavos,
                detalle: `${diaLargo(d.fecha)} · ${d.ventas} ${d.ventas === 1 ? 'venta' : 'ventas'} · Bs ${d.total}`,
              }))}
            />
          </div>
        )}
      </Widget>

      <div className="row">
        <div className="col-lg-7">
          <Widget
            titulo="Productos más vendidos"
            icono="trophy"
            sinRelleno
            acciones={
              <button type="button" className="btn-enlace" disabled={!data?.productos.length}
                onClick={() => data && descargarCsv(`productos_mas_vendidos_${sufijo}`, ['Código', 'Producto', 'Unidades', 'Total (Bs)'], data.productos.map((p) => [p.codigo, p.descripcion, p.unidades, p.total]))}>
                <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
              </button>
            }
          >
            <TablaVacia vacia={!!data && data.productos.length === 0}>
              <table className="table table-condensed">
                <thead><tr><th>#</th><th>Producto</th><th className="text-right">Unid.</th><th className="col-barra">Total (Bs)</th></tr></thead>
                <tbody>
                  {data?.productos.map((p, i) => (
                    <tr key={p.id}>
                      <td className="col-id">{i + 1}</td>
                      <td><strong className="producto-nombre">{p.descripcion}</strong><small className="producto-sub">{p.codigo}</small></td>
                      <td className="text-right">{p.unidades}</td>
                      <td className="col-barra"><BarraDato valor={p.totalCentavos} maximo={maxProducto} texto={p.total} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaVacia>
          </Widget>
        </div>
        <div className="col-lg-5">
          <Widget
            titulo="Ventas por vendedor"
            icono="user"
            sinRelleno
            acciones={
              <button type="button" className="btn-enlace" disabled={!data?.vendedores.length}
                onClick={() => data && descargarCsv(`ventas_por_vendedor_${sufijo}`, ['Vendedor', 'Ventas', 'Total (Bs)'], data.vendedores.map((v) => [v.nombre, v.ventas, v.total]))}>
                <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
              </button>
            }
          >
            <TablaVacia vacia={!!data && data.vendedores.length === 0}>
              <table className="table table-condensed">
                <thead><tr><th>Vendedor</th><th className="text-right">Ventas</th><th className="col-barra">Total (Bs)</th></tr></thead>
                <tbody>
                  {data?.vendedores.map((v) => (
                    <tr key={v.nombre}>
                      <td>{v.nombre}</td>
                      <td className="text-right">{v.ventas}</td>
                      <td className="col-barra"><BarraDato valor={v.totalCentavos} maximo={maxVendedor} texto={v.total} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaVacia>
          </Widget>
        </div>
      </div>
      {verPdf && (
        <ReportePdfModal
          titulo="Reporte de ventas"
          nombreArchivo={`reporte-ventas_${sufijo}.pdf`}
          cargar={() => reportesApi.ventasPdf(desde, hasta)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}

function TablaVacia({ vacia, children }: { vacia: boolean; children: ReactNode }) {
  if (vacia) return <p className="padding-8 text-muted">Sin ventas en este período.</p>;
  return <div className="table-responsive">{children}</div>;
}
