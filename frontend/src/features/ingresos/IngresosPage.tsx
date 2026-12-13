import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/lib/exportar';
import { PERIODOS, textoPeriodo, type Periodo } from '@/shared/lib/periodos';
import { BarraFiltros, CampoFiltro } from '@/shared/ui/BarraFiltros';
import { BotonIcono } from '@/shared/ui/BotonesFila';
import { CampoPeriodo } from '@/shared/ui/CampoPeriodo';
import { Infobox } from '@/shared/ui/Infobox';
import { MultiSelect } from '@/shared/ui/MultiSelect';
import { TablaPaginada, type Columna } from '@/shared/ui/TablaPaginada';
import { Tooltip } from '@/shared/ui/Tooltip';
import { Widget } from '@/shared/ui/Widget';
import { formatearFechaHora, formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { ingresosApi, NOMBRE_METODO, useCategoriasIngreso, useIngresos, type Ingreso, type MetodoIngreso } from './api';
import { NuevoIngresoModal } from './NuevoIngresoModal';
import { DetalleIngresoModal } from './DetalleIngresoModal';

interface Filtros {
  estado: 'todos' | 'validos' | 'anulados';
  categoriaIds: number[];
  metodos: MetodoIngreso[];
  usuarioIds: number[];
  periodo: Periodo;
}

const COLOR_METODO: Record<MetodoIngreso, string> = { efectivo: 'label-success', qr: 'label-info', mixto: 'label-warning' };

// Otros ingresos (no son ventas): los de efectivo entran a la caja abierta.
export function IngresosPage() {
  const listado = useListado(10, { campo: 'id', dir: 'desc' });
  const filtros = useFiltros<Filtros>({ estado: 'todos', categoriaIds: [], metodos: [], usuarioIds: [], periodo: PERIODOS.mes() }, listado.reiniciarPagina);
  const [nuevo, setNuevo] = useState(false);
  const [detalle, setDetalle] = useState<number | null>(null);
  const categorias = useCategoriasIngreso();
  const usuarios = useQuery({ queryKey: ['ingresos', 'usuarios'], queryFn: ingresosApi.usuarios, staleTime: 5 * 60_000 });

  const f = filtros.aplicados;
  const b = filtros.borrador;
  const parametros = {
    estado: f.estado,
    categoriaIds: f.categoriaIds.join(',') || undefined,
    metodos: f.metodos.join(',') || undefined,
    usuarioIds: f.usuarioIds.join(',') || undefined,
    desde: f.periodo.desde || undefined,
    hasta: f.periodo.hasta || undefined,
  };
  const consulta = useIngresos({ ...listado.parametros, ...parametros });
  const d = consulta.data;
  const periodo = textoPeriodo(f.periodo).toLowerCase();

  const columnas: Columna<Ingreso>[] = [
    { titulo: 'N°', orden: 'id', celda: (g) => <span className="codigo-barras">{String(g.id).padStart(5, '0')}</span> },
    {
      titulo: 'Fecha',
      orden: 'fecha',
      celda: (g) => (
        <>
          <span className="hidden-xs">{formatearFechaHora(g.fecha)}</span>
          <span className="visible-xs-inline">{formatearFechaHoraCorta(g.fecha)}</span>
        </>
      ),
    },
    {
      titulo: 'Ingreso',
      orden: 'descripcion',
      celda: (g) => (
        <>
          <strong className="producto-nombre">{g.descripcion}</strong>
          <small className="producto-sub">{g.categoria.nombre}{g.comprobante ? ` · Comp. ${g.comprobante}` : ''}</small>
        </>
      ),
    },
    { titulo: 'Recibido', orden: 'metodo', ocultarEnMovil: true, className: 'text-center', celda: (g) => <span className={`label label-sm ${COLOR_METODO[g.metodo]}`}>{NOMBRE_METODO[g.metodo]}</span> },
    { titulo: 'Registró', orden: 'usuario', ocultarEnMovil: true, celda: (g) => g.usuario.nombre },
    {
      titulo: 'Monto (Bs)',
      orden: 'monto',
      className: 'text-right',
      celda: (g) =>
        g.anulado ? (
          <span className="total-anulado"><span className="label label-danger label-sm">Anulado</span> <del>{g.monto}</del></span>
        ) : (
          <strong>{g.monto}</strong>
        ),
    },
    { titulo: 'Ver', className: 'col-acciones', celda: (g) => <BotonIcono icono="eye" titulo="Ver ingreso" etiqueta={`Ver ingreso ${g.id}`} onClick={() => setDetalle(g.id)} /> },
  ];

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="green" icono="plus-circle" valor={d && `Bs ${d.totalIngresado}`} titulo={`Ingresado (${periodo})`} ayuda="Total ingresado en el período." />
        <Infobox color="orange" icono="money" valor={d && `Bs ${d.porMetodo.efectivo}`} titulo="A la caja (efectivo)" ayuda="Ingresos en efectivo al cajón." />
        <Infobox color="blue" icono="qrcode" valor={d && `Bs ${d.porMetodo.qr}`} titulo="Por QR" ayuda="Ingresos cobrados por QR." />
      </div>

      <Widget
        titulo="Otros ingresos"
        icono="plus-circle"
        acciones={
          <Tooltip texto="Registrar un ingreso">
            <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setNuevo(true)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo ingreso
            </button>
          </Tooltip>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Otros ingresos"
          archivo="otros-ingresos"
          exportar={(formato) => exportar('/ingresos/exportar', formato, { ...parametros, q: listado.parametros.q, orden: listado.parametros.orden, dir: listado.parametros.dir })}
        >
          <CampoFiltro etiqueta="Estado" id="f-estado" ancho="sm">
            <select id="f-estado" className="form-control input-sm" value={b.estado} onChange={(e) => filtros.cambiar('estado', e.target.value as Filtros['estado'])}>
              <option value="todos">Todos</option>
              <option value="validos">Válidos</option>
              <option value="anulados">Anulados</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Categoría" id="f-categoria" ancho="lg">
            <MultiSelect id="f-categoria" valor={b.categoriaIds} onCambiar={(v) => filtros.cambiar('categoriaIds', v)} opciones={categorias.data?.map((c) => ({ valor: c.id, texto: c.nombre }))} placeholder="Todas" cargando={categorias.isLoading} />
          </CampoFiltro>
          <CampoFiltro etiqueta="Recibido" id="f-pago" ancho="sm">
            <MultiSelect id="f-pago" valor={b.metodos} onCambiar={(v) => filtros.cambiar('metodos', v)} opciones={(Object.keys(NOMBRE_METODO) as MetodoIngreso[]).map((m) => ({ valor: m, texto: NOMBRE_METODO[m] }))} />
          </CampoFiltro>
          <CampoFiltro etiqueta="Registró" id="f-usuario" ancho="md">
            <MultiSelect id="f-usuario" valor={b.usuarioIds} onCambiar={(v) => filtros.cambiar('usuarioIds', v)} opciones={usuarios.data?.map((u) => ({ valor: u.id, texto: u.nombre }))} cargando={usuarios.isLoading} />
          </CampoFiltro>
          <CampoFiltro etiqueta="Período" ancho="md">
            <CampoPeriodo valor={b.periodo} onCambiar={(p) => filtros.cambiar('periodo', p)} />
          </CampoFiltro>
        </BarraFiltros>
        <TablaPaginada
          columnas={columnas}
          resultado={d}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(g) => g.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          ocultarBuscador
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
          orden={listado.orden}
          onOrdenar={listado.ordenar}
        />
      </Widget>

      {nuevo && <NuevoIngresoModal onCerrar={() => setNuevo(false)} />}
      {detalle !== null && <DetalleIngresoModal ingresoId={detalle} onCerrar={() => setDetalle(null)} />}
    </>
  );
}
