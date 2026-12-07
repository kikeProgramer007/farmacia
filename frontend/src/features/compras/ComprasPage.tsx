import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/lib/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/ui/BarraFiltros';
import { BotonIcono } from '@/shared/ui/BotonesFila';
import { CampoPeriodo } from '@/shared/ui/CampoPeriodo';
import { PERIODOS, textoPeriodo, type Periodo } from '@/shared/lib/periodos';
import { Infobox } from '@/shared/ui/Infobox';
import { MultiSelect } from '@/shared/ui/MultiSelect';
import { TablaPaginada, type Columna } from '@/shared/ui/TablaPaginada';
import { Tooltip } from '@/shared/ui/Tooltip';
import { Widget } from '@/shared/ui/Widget';
import { formatearFechaHora, formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { useProveedores } from '@/features/proveedores/api';
import { DetalleCompraModal } from './DetalleCompraModal';
import { IngresoStockModal } from './IngresoStock';
import { NuevaCompraModal } from './NuevaCompra';
import { useCompras } from './hooks';
import { comprasApi } from './api';
import type { CompraResumen } from './types';

interface Filtros {
  estado: 'todas' | 'validas' | 'anuladas';
  proveedorIds: number[];
  usuarioIds: number[];
  periodo: Periodo;
}

// Historial de compras (ingresos de mercadería).
export function ComprasPage() {
  const listado = useListado(10);
  const filtros = useFiltros<Filtros>({ estado: 'todas', proveedorIds: [], usuarioIds: [], periodo: PERIODOS.mes() }, listado.reiniciarPagina);
  const [detalle, setDetalle] = useState<number | null>(null);
  const [nuevaCompra, setNuevaCompra] = useState(false);
  const [ingresoStock, setIngresoStock] = useState(false);
  // Al volver a tocar "Compras" en el menú se cierra el modal abierto.
  const { key } = useLocation();
  useEffect(() => {
    setNuevaCompra(false);
    setIngresoStock(false);
  }, [key]);
  const proveedores = useProveedores();
  const usuarios = useQuery({ queryKey: ['compras', 'usuarios'], queryFn: comprasApi.usuarios, staleTime: 5 * 60_000 });

  const f = filtros.aplicados;
  const parametros = {
    estado: f.estado,
    proveedorIds: f.proveedorIds.join(',') || undefined,
    usuarioIds: f.usuarioIds.join(',') || undefined,
    desde: f.periodo.desde || undefined,
    hasta: f.periodo.hasta || undefined,
  };
  const consulta = useCompras({ ...listado.parametros, ...parametros });
  const b = filtros.borrador;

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
    {
      titulo: 'Tipo',
      ocultarEnMovil: true,
      celda: (c) =>
        c.ingresoStock ? (
          <span className="label label-info label-sm">Ingreso de stock</span>
        ) : (
          <span className="label label-success label-sm">Compra</span>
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
    {
      titulo: 'Ver',
      className: 'col-acciones',
      celda: (c) => (
        <BotonIcono
          icono="eye"
          titulo={c.ingresoStock ? 'Ver ingreso' : 'Ver compra'}
          etiqueta={`${c.ingresoStock ? 'Ver ingreso' : 'Ver compra'} ${c.id}`}
          onClick={() => setDetalle(c.id)}
        />
      ),
    },
  ];

  const periodo = textoPeriodo(f.periodo).toLowerCase();

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="blue" icono="truck" valor={consulta.data ? `Bs ${consulta.data.totalComprado}` : undefined} titulo={`Comprado (${periodo})`} ayuda="Total comprado en el período." />
        <Infobox color="grey" icono="list" valor={consulta.data?.total} titulo={`Compras (${periodo})`} ayuda="Cantidad de compras del período." />
      </div>
      <Widget
        titulo="Compras"
        icono="truck"
        acciones={
          <>
            <Tooltip texto="Mercadería que llegó: cantidad, costo y fechas (vence, fabricado, comprado)">
              <button type="button" className="btn btn-sm btn-white btn-success btn-accion" onClick={() => setIngresoStock(true)}>
                <i className="ace-icon fa fa-cubes" aria-hidden="true" /> Ingreso de stock
              </button>
            </Tooltip>{' '}
            <Tooltip texto="Compra con proveedor; también registra lotes con fechas">
              <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setNuevaCompra(true)}>
                <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nueva compra
              </button>
            </Tooltip>
          </>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Compras"
          archivo="compras"
          exportar={(formato) => exportar('/compras/exportar', formato, { ...parametros, q: listado.parametros.q })}
        >
          <CampoFiltro etiqueta="Estado" id="f-estado" ancho="sm">
            <select id="f-estado" className="form-control input-sm" value={b.estado} onChange={(e) => filtros.cambiar('estado', e.target.value as Filtros['estado'])}>
              <option value="todas">Todas</option>
              <option value="validas">Válidas</option>
              <option value="anuladas">Anuladas</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Proveedor" id="f-proveedor" ancho="lg">
            <MultiSelect
              id="f-proveedor"
              valor={b.proveedorIds}
              onCambiar={(v) => filtros.cambiar('proveedorIds', v)}
              opciones={proveedores.data?.map((p) => ({ valor: p.id, texto: p.nombre, detalle: p.nit || undefined }))}
              cargando={proveedores.isLoading}
            />
          </CampoFiltro>
          <CampoFiltro etiqueta="Usuario" id="f-usuario" ancho="md">
            <MultiSelect
              id="f-usuario"
              valor={b.usuarioIds}
              onCambiar={(v) => filtros.cambiar('usuarioIds', v)}
              opciones={usuarios.data?.map((u) => ({ valor: u.id, texto: u.nombre }))}
              cargando={usuarios.isLoading}
            />
          </CampoFiltro>
          <CampoFiltro etiqueta="Período" ancho="md">
            <CampoPeriodo valor={b.periodo} onCambiar={(p) => filtros.cambiar('periodo', p)} />
          </CampoFiltro>
        </BarraFiltros>
        <TablaPaginada
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(c) => c.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          ocultarBuscador
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
        />
      </Widget>
      {detalle !== null && <DetalleCompraModal compraId={detalle} onCerrar={() => setDetalle(null)} />}
      {ingresoStock && <IngresoStockModal onCerrar={() => setIngresoStock(false)} />}
      {nuevaCompra && <NuevaCompraModal onCerrar={() => setNuevaCompra(false)} />}
    </>
  );
}
