import { useState } from 'react';
import { mensajeDeError } from '@/shared/lib/errores';
import { descargarCsv } from '@/shared/lib/csv';
import { BarraDato } from '@/shared/ui/BarraDato';
import { Infobox } from '@/shared/ui/Infobox';
import { Widget } from '@/shared/ui/Widget';
import { useReporteInventario } from './hooks';
import { reportesApi } from './api';
import { hoyISO } from '@/features/productos/fechas';
import { ReportePdfModal } from './ReportePdfModal';

// Foto actual del inventario: valor a precio de venta, alertas y desglose por tipo.
export function ReporteInventario() {
  const { data, isLoading, error } = useReporteInventario();
  const [verPdf, setVerPdf] = useState(false);
  if (error) return <div className="alert alert-danger">{mensajeDeError(error)}</div>;
  const r = data?.resumen;
  const maximo = Math.max(0, ...(data?.porTipo.map((t) => t.valorCentavos) ?? []));

  return (
    <>
      <div className="filtros-reporte">
        <span className="periodo-texto">Situación actual del inventario</span>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setVerPdf(true)}>
          <i className="ace-icon fa fa-file-pdf-o" aria-hidden="true" /> Reporte PDF
        </button>
      </div>
      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={r && `Bs ${r.valor}`} titulo="Valor del inventario" />
        <Infobox color="blue" icono="medkit" valor={r?.productos} titulo="Productos activos" />
        <Infobox color="blue" icono="cubes" valor={r?.unidades} titulo="Unidades en stock" />
        <Infobox color="orange" icono="exclamation-triangle" valor={r?.stockBajo} titulo={r?.sinStock ? `Stock bajo · ${r.sinStock} sin stock` : 'Stock bajo'} />
        <Infobox color="red" icono="ban" valor={r && `${r.vencidos} / ${r.porVencer}`} titulo="Vencidos / por vencer" />
      </div>

      <Widget
        titulo="Inventario por tipo de producto"
        icono="tags"
        sinRelleno
        acciones={
          <button type="button" className="btn-enlace" disabled={!data}
            onClick={() => data && descargarCsv(`inventario_por_tipo_${new Date().toLocaleDateString('en-CA')}`, ['Tipo', 'Productos', 'Unidades', 'Valor (Bs)'], data.porTipo.map((t) => [t.tipo, t.productos, t.unidades, t.valor]))}>
            <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
          </button>
        }
      >
        {isLoading ? (
          <p className="padding-8 text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Calculando…</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-condensed">
              <thead><tr><th>Tipo</th><th className="text-right">Productos</th><th className="text-right">Unidades</th><th className="col-barra">Valor (Bs)</th></tr></thead>
              <tbody>
                {data?.porTipo.map((t) => (
                  <tr key={t.tipo}>
                    <td>{t.tipo}</td>
                    <td className="text-right">{t.productos}</td>
                    <td className="text-right">{t.unidades}</td>
                    <td className="col-barra"><BarraDato valor={t.valorCentavos} maximo={maximo} texto={t.valor} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Widget>
      <p className="nota-reporte text-muted">
        <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> El valor se calcula con el precio de venta actual × unidades en stock.
      </p>
      {verPdf && (
        <ReportePdfModal
          titulo="Reporte de inventario"
          nombreArchivo={`reporte-inventario_${hoyISO()}.pdf`}
          cargar={reportesApi.inventarioPdf}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}
