import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useLaboratorios, usePresentaciones, useTipos } from '@/features/catalogos/hooks';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/lib/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/ui/BarraFiltros';
import { Infobox } from '@/shared/ui/Infobox';
import { MultiSelect } from '@/shared/ui/MultiSelect';
import { Widget } from '@/shared/ui/Widget';
import { useResumenProductos } from './hooks';
import { ProductoModal } from './ProductoModal';
import { ProductosTabla } from './ProductosTabla';
import { LotesModal } from './LotesModal';
import { ImportarProductosModal } from './ImportarProductosModal';
import type { AlertaProducto, Producto } from './types';

interface Filtros {
  stock: '' | 'agotados' | 'stock_bajo' | 'con_stock';
  vencimiento: '' | 'por_vencer' | 'vencidos';
  tipoIds: number[];
  presentacionIds: number[];
  laboratorioIds: number[];
}

const VACIO: Filtros = { stock: '', vencimiento: '', tipoIds: [], presentacionIds: [], laboratorioIds: [] };

/** Un indicador (o ?alerta= de la campana) se traduce a los filtros de stock o vencimiento. */
function filtrosDeAlerta(alerta: AlertaProducto | undefined): Filtros {
  if (alerta === 'agotados' || alerta === 'stock_bajo') return { ...VACIO, stock: alerta };
  if (alerta === 'por_vencer' || alerta === 'vencidos') return { ...VACIO, vencimiento: alerta };
  return VACIO;
}

// Pantalla de productos: indicadores (que filtran la tabla) + filtros + catálogo + modal para crear/editar.
export function ProductosPage() {
  const { puede } = useAuth();
  const listado = useListado(10);
  const resumen = useResumenProductos();
  // Filtro inicial desde la URL (ej: la campana de notificaciones abre /productos?alerta=agotados).
  const [url] = useSearchParams();
  const filtros = useFiltros<Filtros>(filtrosDeAlerta(alertaDeUrl(url.get('alerta'))), listado.reiniciarPagina);
  const tipos = useTipos();
  const presentaciones = usePresentaciones();
  const laboratorios = useLaboratorios();
  // undefined = modal cerrado | null = nuevo | Producto = editando
  const [enModal, setEnModal] = useState<Producto | null | undefined>(undefined);
  const [verLotes, setVerLotes] = useState<Producto | null>(null);
  const [importando, setImportando] = useState(false);

  const f = filtros.aplicados;
  const b = filtros.borrador;
  const parametros = {
    stock: f.stock || undefined,
    vencimiento: f.vencimiento || undefined,
    tipoIds: f.tipoIds.join(',') || undefined,
    presentacionIds: f.presentacionIds.join(',') || undefined,
    laboratorioIds: f.laboratorioIds.join(',') || undefined,
  };
  const sinFiltros = JSON.stringify(f) === JSON.stringify(VACIO);
  const indicador = (alerta: AlertaProducto) => (f.stock === alerta || f.vencimiento === alerta) && JSON.stringify(f) === JSON.stringify(filtrosDeAlerta(alerta));
  const alternar = (alerta: AlertaProducto | undefined) => filtros.fijar(alerta && !indicador(alerta) ? filtrosDeAlerta(alerta) : VACIO);
  const r = resumen.data;

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="blue" icono="medkit" valor={r?.total} titulo="Productos activos" activo={sinFiltros} onClick={() => alternar(undefined)} />
        <Infobox color="grey" icono="times-circle" valor={r?.agotados} titulo="Agotados" activo={indicador('agotados')} onClick={() => alternar('agotados')} />
        <Infobox color="orange" icono="exclamation-triangle" valor={r?.stockBajo} titulo="Stock bajo" activo={indicador('stock_bajo')} onClick={() => alternar('stock_bajo')} />
        <Infobox color="brown" icono="clock-o" valor={r?.porVencer} titulo={`Vencen en ${r?.diasPorVencer ?? 60} días`} activo={indicador('por_vencer')} onClick={() => alternar('por_vencer')} />
        <Infobox color="red" icono="ban" valor={r?.vencidos} titulo="Vencidos" activo={indicador('vencidos')} onClick={() => alternar('vencidos')} />
      </div>

      <Widget
        titulo="Catálogo de productos"
        icono="list-ul"
        acciones={
          <>
            {!sinFiltros && (
              <button type="button" className="btn btn-sm btn-default btn-accion" onClick={() => filtros.fijar(VACIO)}>
                <i className="ace-icon fa fa-times" aria-hidden="true" /> Quitar filtros
              </button>
            )}{' '}
            <button type="button" className="btn btn-sm btn-white btn-success btn-accion" onClick={() => setImportando(true)} title="Registrar o actualizar muchos productos desde un Excel">
              <i className="ace-icon fa fa-file-excel-o" aria-hidden="true" /> Importar
            </button>{' '}
            <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo producto
            </button>
          </>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Catálogo de productos"
          archivo="productos"
          exportar={(formato) => exportar('/productos/exportar', formato, { ...parametros, q: listado.parametros.q })}
        >
          <CampoFiltro etiqueta="Stock" id="f-stock" ancho="sm">
            <select id="f-stock" className="form-control input-sm" value={b.stock} onChange={(e) => filtros.cambiar('stock', e.target.value as Filtros['stock'])}>
              <option value="">Todos</option>
              <option value="con_stock">Con stock</option>
              <option value="stock_bajo">Stock bajo</option>
              <option value="agotados">Agotados</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Vencimiento" id="f-vence" ancho="sm">
            <select id="f-vence" className="form-control input-sm" value={b.vencimiento} onChange={(e) => filtros.cambiar('vencimiento', e.target.value as Filtros['vencimiento'])}>
              <option value="">Todos</option>
              <option value="por_vencer">Por vencer</option>
              <option value="vencidos">Vencidos</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Tipo" id="f-tipo" ancho="md">
            <MultiSelect id="f-tipo" valor={b.tipoIds} onCambiar={(v) => filtros.cambiar('tipoIds', v)} opciones={tipos.data?.map((t) => ({ valor: t.id, texto: t.nombre }))} cargando={tipos.isLoading} />
          </CampoFiltro>
          <CampoFiltro etiqueta="Presentación" id="f-presentacion" ancho="md">
            <MultiSelect
              id="f-presentacion"
              valor={b.presentacionIds}
              onCambiar={(v) => filtros.cambiar('presentacionIds', v)}
              opciones={presentaciones.data?.map((p) => ({ valor: p.id, texto: p.nombre, detalle: p.nombreCorto }))}
              placeholder="Todas"
              cargando={presentaciones.isLoading}
            />
          </CampoFiltro>
          <CampoFiltro etiqueta="Laboratorio" id="f-laboratorio" ancho="md">
            <MultiSelect id="f-laboratorio" valor={b.laboratorioIds} onCambiar={(v) => filtros.cambiar('laboratorioIds', v)} opciones={laboratorios.data?.map((l) => ({ valor: l.id, texto: l.nombre }))} cargando={laboratorios.isLoading} />
          </CampoFiltro>
        </BarraFiltros>
        <ProductosTabla
          parametros={{ ...listado.parametros, ...parametros }}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          ocultarBuscador
          onCambiarPagina={listado.setPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onEditar={puede('productos') ? setEnModal : undefined}
          onVerLotes={setVerLotes}
        />
      </Widget>

      {enModal !== undefined && <ProductoModal producto={enModal} onCerrar={() => setEnModal(undefined)} />}
      {importando && <ImportarProductosModal onCerrar={() => setImportando(false)} />}
      {verLotes && <LotesModal producto={verLotes} puedeAjustar={puede('productos')} onCerrar={() => setVerLotes(null)} />}
    </>
  );
}

const ALERTAS: AlertaProducto[] = ['agotados', 'stock_bajo', 'por_vencer', 'vencidos'];

function alertaDeUrl(valor: string | null): AlertaProducto | undefined {
  return ALERTAS.find((a) => a === valor);
}
