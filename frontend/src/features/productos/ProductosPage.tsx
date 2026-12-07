import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { IngresoStockModal } from '@/features/compras/IngresoStock';
import { useLaboratorios, usePresentaciones, useTipos } from '@/features/catalogos/hooks';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/lib/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/ui/BarraFiltros';
import { Infobox } from '@/shared/ui/Infobox';
import { MultiSelect } from '@/shared/ui/MultiSelect';
import { Tooltip } from '@/shared/ui/Tooltip';
import { Widget } from '@/shared/ui/Widget';
import { useResumenProductos } from './hooks';
import { ProductoModal } from './ProductoModal';
import { ProductosTabla } from './ProductosTabla';
import { AjusteStockModal } from './LotesModal';
import { ImportarProductosModal } from './ImportarProductosModal';
import type { AlertaProducto, Producto } from './types';

interface Filtros {
  stock: '' | 'agotados' | 'stock_bajo' | 'con_stock';
  tipoIds: number[];
  presentacionIds: number[];
  laboratorioIds: number[];
}

const VACIO: Filtros = { stock: '', tipoIds: [], presentacionIds: [], laboratorioIds: [] };

function filtrosDeAlerta(alerta: AlertaProducto | undefined): Filtros {
  if (alerta === 'agotados' || alerta === 'stock_bajo') return { ...VACIO, stock: alerta };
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
  const [ajustando, setAjustando] = useState<Producto | null>(null);
  const [importando, setImportando] = useState(false);
  const [ingresoStock, setIngresoStock] = useState(false);

  const f = filtros.aplicados;
  const b = filtros.borrador;
  const parametros = {
    stock: f.stock || undefined,
    tipoIds: f.tipoIds.join(',') || undefined,
    presentacionIds: f.presentacionIds.join(',') || undefined,
    laboratorioIds: f.laboratorioIds.join(',') || undefined,
  };
  const sinFiltros = JSON.stringify(f) === JSON.stringify(VACIO);
  const indicador = (alerta: AlertaProducto) => f.stock === alerta && JSON.stringify(f) === JSON.stringify(filtrosDeAlerta(alerta));
  const alternar = (alerta: AlertaProducto | undefined) => filtros.fijar(alerta && !indicador(alerta) ? filtrosDeAlerta(alerta) : VACIO);
  const r = resumen.data;

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="blue" icono="medkit" valor={r?.total} titulo="Productos activos" ayuda="Todos los productos. Clic para quitar filtros." activo={sinFiltros} onClick={() => alternar(undefined)} />
        <Infobox color="grey" icono="times-circle" valor={r?.agotados} titulo="Agotados" ayuda="Sin stock. Clic para filtrar." activo={indicador('agotados')} onClick={() => alternar('agotados')} />
        <Infobox color="orange" icono="exclamation-triangle" valor={r?.stockBajo} titulo="Stock bajo" ayuda="En o bajo el mínimo. Clic para filtrar." activo={indicador('stock_bajo')} onClick={() => alternar('stock_bajo')} />
      </div>

      <Widget
        titulo="Catálogo de productos"
        icono="list-ul"
        acciones={
          <>
            {!sinFiltros && (
              <Tooltip texto="Quitar filtros">
                <button type="button" className="btn btn-sm btn-default btn-accion" onClick={() => filtros.fijar(VACIO)}>
                  <i className="ace-icon fa fa-times" aria-hidden="true" /> Quitar filtros
                </button>
              </Tooltip>
            )}{' '}
            {puede('compras') && (
              <>
                <Tooltip texto="Ingreso de stock: mercadería nueva con fechas de lote">
                  <button type="button" className="btn btn-sm btn-white btn-info btn-accion" onClick={() => setIngresoStock(true)}>
                    <i className="ace-icon fa fa-cubes" aria-hidden="true" /> Ingreso de stock
                  </button>
                </Tooltip>{' '}
              </>
            )}
            <Tooltip texto="Importar: catálogo desde Excel (no es reposición del día a día)">
              <button type="button" className="btn btn-sm btn-white btn-success btn-accion" onClick={() => setImportando(true)}>
                <i className="ace-icon fa fa-file-excel-o" aria-hidden="true" /> Importar
              </button>
            </Tooltip>{' '}
            <Tooltip texto="Nuevo producto">
              <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
                <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo producto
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
          onAjustar={setAjustando}
        />
      </Widget>

      {enModal !== undefined && <ProductoModal producto={enModal} onCerrar={() => setEnModal(undefined)} />}
      {importando && <ImportarProductosModal onCerrar={() => setImportando(false)} />}
      {ajustando && <AjusteStockModal producto={ajustando} onCerrar={() => setAjustando(null)} />}
      {ingresoStock && <IngresoStockModal onCerrar={() => setIngresoStock(false)} />}
    </>
  );
}

const ALERTAS: AlertaProducto[] = ['agotados', 'stock_bajo'];

function alertaDeUrl(valor: string | null): AlertaProducto | undefined {
  return ALERTAS.find((a) => a === valor);
}
