import { useState } from 'react';
import { Link } from 'react-router';
import { useListado } from '@/shared/hooks/useListado';
import { mensajeDeError } from '@/shared/lib/errores';
import { BotonIcono } from '@/shared/ui/BotonesFila';
import { Infobox } from '@/shared/ui/Infobox';
import { TablaPaginada, type Columna } from '@/shared/ui/TablaPaginada';
import { Widget } from '@/shared/ui/Widget';
import { formatearFechaHora, formatearFechaHoraCorta, hoyISO, inicioDeMesISO } from '@/features/ventas/fechas';
import { DetalleCompraModal } from './DetalleCompraModal';
import { useCompras } from './hooks';
import type { CompraResumen } from './types';

type Periodo = 'hoy' | 'mes' | 'todo';

// Historial de compras (ingresos de mercadería).
export function ComprasPage() {
  const listado = useListado(10);
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [detalle, setDetalle] = useState<number | null>(null);
  const fechas = periodo === 'hoy' ? { desde: hoyISO(), hasta: hoyISO() } : periodo === 'mes' ? { desde: inicioDeMesISO(), hasta: hoyISO() } : {};
  const consulta = useCompras({ ...listado.parametros, ...fechas });

  const columnas: Columna<CompraResumen>[] = [
    { titulo: 'N°', celda: (c) => <span className="codigo-barras">{String(c.id).padStart(5, '0')}</span> },
    {
      titulo: 'Fecha',
      celda: (c) => (
        <>
          <span className="hidden-xs">{formatearFechaHora(c.fecha)}</span>
          <span className="visible-xs-inline">{formatearFechaHoraCorta(c.fecha)}</span>
        </>
      ),
    },
    { titulo: 'Proveedor', celda: (c) => c.proveedor || <span className="text-muted">—</span> },
    { titulo: 'Factura', ocultarEnMovil: true, celda: (c) => c.documento || <span className="text-muted">—</span> },
    { titulo: 'Registró', ocultarEnMovil: true, celda: (c) => c.usuario },
    { titulo: 'Productos', ocultarEnMovil: true, className: 'text-center', celda: (c) => <span className="badge badge-grey">{c.productos}</span> },
    {
      titulo: 'Total (Bs)',
      className: 'text-right',
      celda: (c) =>
        c.anulada ? (
          <span className="total-anulado"><span className="label label-danger label-sm">Anulada</span> <del>{c.total}</del></span>
        ) : (
          <strong>{c.total}</strong>
        ),
    },
    { titulo: 'Ver', className: 'col-acciones', celda: (c) => <BotonIcono icono="eye" titulo={`Ver compra ${c.id}`} onClick={() => setDetalle(c.id)} /> },
  ];

  const etiqueta = { hoy: 'hoy', mes: 'este mes', todo: 'en total' }[periodo];

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="blue" icono="truck" valor={consulta.data ? `Bs ${consulta.data.totalComprado}` : undefined} titulo={`Comprado ${etiqueta}`} />
        <Infobox color="grey" icono="list" valor={consulta.data?.total} titulo={`Compras ${etiqueta}`} />
      </div>
      <Widget
        titulo="Compras"
        icono="truck"
        acciones={
          <>
            <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Período">
              {(['hoy', 'mes', 'todo'] as const).map((p) => (
                <button key={p} type="button" className={`btn ${periodo === p ? 'btn-primary' : 'btn-default'}`} aria-pressed={periodo === p}
                  onClick={() => { setPeriodo(p); listado.reiniciarPagina(); }}>
                  {{ hoy: 'Hoy', mes: 'Este mes', todo: 'Todo' }[p]}
                </button>
              ))}
            </div>{' '}
            <Link to="/compras/nueva" className="btn btn-sm btn-primary btn-accion">
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nueva compra
            </Link>
          </>
        }
      >
        <TablaPaginada
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? mensajeDeError(consulta.error) : null}
          claveFila={(c) => c.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
        />
      </Widget>
      {detalle !== null && <DetalleCompraModal compraId={detalle} onCerrar={() => setDetalle(null)} />}
    </>
  );
}
