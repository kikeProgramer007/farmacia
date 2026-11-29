import { useState } from 'react';
import { useListado } from '@/shared/hooks/useListado';
import { mensajeDeError } from '@/shared/lib/errores';
import { BotonIcono } from '@/shared/ui/BotonesFila';
import { Infobox } from '@/shared/ui/Infobox';
import { TablaPaginada, type Columna } from '@/shared/ui/TablaPaginada';
import { Widget } from '@/shared/ui/Widget';
import { DetalleVentaModal } from './DetalleVentaModal';
import { formatearFechaHora, formatearFechaHoraCorta, hoyISO, inicioDeMesISO } from './fechas';
import { useVentas } from './hooks';
import type { EstadoVenta, VentaResumen } from './types';

type Periodo = 'hoy' | 'mes' | 'todo' | 'rango';

export function HistorialVentasPage() {
  const listado = useListado(10);
  const [periodo, setPeriodo] = useState<Periodo>('hoy');
  const [rango, setRango] = useState({ desde: hoyISO(), hasta: hoyISO() });
  const [detalle, setDetalle] = useState<number | null>(null);
  const [estado, setEstado] = useState<EstadoVenta>('todas');

  const fechas =
    periodo === 'hoy' ? { desde: hoyISO(), hasta: hoyISO() }
    : periodo === 'mes' ? { desde: inicioDeMesISO(), hasta: hoyISO() }
    : periodo === 'rango' ? rango
    : {};
  const consulta = useVentas({ ...listado.parametros, ...fechas, estado });

  const elegir = (p: Periodo) => {
    setPeriodo(p);
    listado.reiniciarPagina();
  };

  const columnas: Columna<VentaResumen>[] = [
    { titulo: 'N°', celda: (v) => <span className="codigo-barras">{String(v.id).padStart(6, '0')}</span> },
    {
      titulo: 'Fecha',
      celda: (v) => (
        <>
          <span className="hidden-xs">{formatearFechaHora(v.fecha)}</span>
          <span className="visible-xs-inline">{formatearFechaHoraCorta(v.fecha)}</span>
        </>
      ),
    },
    { titulo: 'Cliente', celda: (v) => v.cliente },
    { titulo: 'Atendió', ocultarEnMovil: true, celda: (v) => v.usuario },
    { titulo: 'Productos', ocultarEnMovil: true, className: 'text-center', celda: (v) => <span className="badge badge-grey">{v.productos}</span> },
    {
      titulo: 'Pago',
      ocultarEnMovil: true,
      className: 'text-center',
      celda: (v) => <span className={`label label-sm ${v.metodoPago === 'efectivo' ? 'label-success' : v.metodoPago === 'qr' ? 'label-info' : 'label-purple'}`}>{{ efectivo: 'Efectivo', qr: 'QR', mixto: 'Mixto' }[v.metodoPago]}</span>,
    },
    {
      titulo: 'Total (Bs)',
      className: 'text-right',
      celda: (v) =>
        v.anulada ? (
          <span className="total-anulado">
            <span className="label label-danger label-sm" title="Venta anulada">
              <span className="hidden-xs">Anulada</span>
              <i className="ace-icon fa fa-ban visible-xs-inline" aria-hidden="true" />
            </span>{' '}
            <del>{v.total}</del>
          </span>
        ) : (
          <strong>{v.total}</strong>
        ),
    },
    {
      titulo: 'Ver',
      className: 'col-acciones',
      celda: (v) => <BotonIcono icono="eye" titulo={`Ver venta ${v.id}`} onClick={() => setDetalle(v.id)} />,
    },
  ];

  const etiquetaPeriodo = { hoy: 'hoy', mes: 'este mes', todo: 'en total', rango: 'en el rango' }[periodo];

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="money" valor={consulta.data ? `Bs ${consulta.data.totalVendido}` : undefined} titulo={`Vendido ${etiquetaPeriodo}`} />
        <Infobox color="blue" icono="shopping-cart" valor={consulta.data?.ventasValidas} titulo={`Ventas ${etiquetaPeriodo}`} />
      </div>

      <Widget
        titulo="Historial de ventas"
        icono="history"
        acciones={
          <>
          <select className="form-control input-sm filtro-estado" aria-label="Estado de las ventas" value={estado}
            onChange={(e) => { setEstado(e.target.value as EstadoVenta); listado.reiniciarPagina(); }}>
            <option value="todas">Todas</option>
            <option value="validas">Válidas</option>
            <option value="anuladas">Anuladas</option>
          </select>
          <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Período">
            {(['hoy', 'mes', 'todo', 'rango'] as const).map((p) => (
              <button key={p} type="button" className={`btn ${periodo === p ? 'btn-primary' : 'btn-default'}`} aria-pressed={periodo === p} onClick={() => elegir(p)}>
                {{ hoy: 'Hoy', mes: 'Este mes', todo: 'Todo', rango: 'Rango' }[p]}
              </button>
            ))}
          </div>
          </>
        }
      >
        {periodo === 'rango' && (
          <div className="filtro-rango">
            <label>Desde <input type="date" className="form-control input-sm" value={rango.desde} max={rango.hasta}
              onChange={(e) => { setRango((r) => ({ ...r, desde: e.target.value })); listado.reiniciarPagina(); }} /></label>
            <label>Hasta <input type="date" className="form-control input-sm" value={rango.hasta} min={rango.desde}
              onChange={(e) => { setRango((r) => ({ ...r, hasta: e.target.value })); listado.reiniciarPagina(); }} /></label>
          </div>
        )}
        <TablaPaginada
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? mensajeDeError(consulta.error) : null}
          claveFila={(v) => v.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
        />
      </Widget>

      {detalle !== null && <DetalleVentaModal ventaId={detalle} onCerrar={() => setDetalle(null)} />}
    </>
  );
}
