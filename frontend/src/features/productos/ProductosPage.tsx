import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { useListado } from '@/shared/hooks/useListado';
import { Infobox } from '@/shared/ui/Infobox';
import { Widget } from '@/shared/ui/Widget';
import { useResumenProductos } from './hooks';
import { ProductoModal } from './ProductoModal';
import { ProductosTabla } from './ProductosTabla';
import { LotesModal } from './LotesModal';
import type { AlertaProducto, Producto } from './types';
import { useSearchParams } from 'react-router';

const TITULOS_FILTRO: Record<AlertaProducto, string> = {
  agotados: 'agotados',
  stock_bajo: 'con stock bajo',
  por_vencer: 'por vencer',
  vencidos: 'vencidos',
};

// Pantalla de productos: indicadores (que filtran la tabla) + catálogo + modal para crear/editar.
export function ProductosPage() {
  const { puede } = useAuth();
  const listado = useListado(10);
  const resumen = useResumenProductos();
  // Filtro inicial desde la URL (ej: la campana de notificaciones abre /productos?alerta=agotados).
  const [busqueda] = useSearchParams();
  const [alerta, setAlerta] = useState<AlertaProducto | undefined>(() => alertaDeUrl(busqueda.get('alerta')));
  // undefined = modal cerrado | null = nuevo | Producto = editando
  const [enModal, setEnModal] = useState<Producto | null | undefined>(undefined);
  const [verLotes, setVerLotes] = useState<Producto | null>(null);

  const filtrar = (valor: AlertaProducto | undefined) => {
    setAlerta((actual) => (actual === valor ? undefined : valor));
    listado.reiniciarPagina();
  };
  const r = resumen.data;

  return (
    <>
      <div className="infobox-container fila-indicadores">
        <Infobox color="blue" icono="medkit" valor={r?.total} titulo="Productos activos" activo={!alerta} onClick={() => filtrar(undefined)} />
        <Infobox color="grey" icono="times-circle" valor={r?.agotados} titulo="Agotados" activo={alerta === 'agotados'} onClick={() => filtrar('agotados')} />
        <Infobox color="orange" icono="exclamation-triangle" valor={r?.stockBajo} titulo="Stock bajo" activo={alerta === 'stock_bajo'} onClick={() => filtrar('stock_bajo')} />
        <Infobox color="brown" icono="clock-o" valor={r?.porVencer} titulo={`Vencen en ${r?.diasPorVencer ?? 60} días`} activo={alerta === 'por_vencer'} onClick={() => filtrar('por_vencer')} />
        <Infobox color="red" icono="ban" valor={r?.vencidos} titulo="Vencidos" activo={alerta === 'vencidos'} onClick={() => filtrar('vencidos')} />
      </div>

      <Widget
        titulo={alerta ? `Productos ${TITULOS_FILTRO[alerta]}` : 'Catálogo de productos'}
        icono="list-ul"
        acciones={
          <>
            {alerta && (
              <button type="button" className="btn btn-sm btn-default btn-accion" onClick={() => filtrar(undefined)}>
                <i className="ace-icon fa fa-times" aria-hidden="true" /> Quitar filtro
              </button>
            )}{' '}
            <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo producto
            </button>
          </>
        }
      >
        <ProductosTabla
          parametros={{ ...listado.parametros, alerta }}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          onCambiarPagina={listado.setPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onEditar={puede('productos') ? setEnModal : undefined}
          onVerLotes={setVerLotes}
        />
      </Widget>

      {enModal !== undefined && <ProductoModal producto={enModal} onCerrar={() => setEnModal(undefined)} />}
      {verLotes && <LotesModal producto={verLotes} puedeAjustar={puede('productos')} onCerrar={() => setVerLotes(null)} />}
    </>
  );
}

function alertaDeUrl(valor: string | null): AlertaProducto | undefined {
  return valor && valor in TITULOS_FILTRO ? (valor as AlertaProducto) : undefined;
}
