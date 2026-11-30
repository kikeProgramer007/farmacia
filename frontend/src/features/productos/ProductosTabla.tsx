import { TablaPaginada, type Columna } from '@/shared/ui/TablaPaginada';
import { BotonesFila, BotonIcono } from '@/shared/ui/BotonesFila';
import { notificar } from '@/shared/lib/notificar';
import { useDesactivarProducto, useProductos } from './hooks';
import { EtiquetaVencimiento } from './EtiquetaVencimiento';
import { textoStock } from './fechas';
import type { ParametrosProductos, Producto } from './types';

interface Props {
  parametros: ParametrosProductos;
  busqueda: string;
  onBuscar: (texto: string) => void;
  onCambiarPagina: (pagina: number) => void;
  onCambiarPorPagina: (cantidad: number) => void;
  onEditar?: (producto: Producto) => void;
  onVerLotes: (producto: Producto) => void;
  /** El buscador está en la barra de filtros. */
  ocultarBuscador?: boolean;
}

export function ProductosTabla({ parametros, busqueda, onBuscar, onCambiarPagina, onCambiarPorPagina, onEditar, onVerLotes, ocultarBuscador }: Props) {
  const consulta = useProductos(parametros);
  const desactivar = useDesactivarProducto();

  const eliminar = async (p: Producto) => {
    const ok = await notificar.confirmar('¿Eliminar producto?', `"${p.descripcion}" dejará de aparecer en el catálogo.`, 'Sí, eliminar');
    if (!ok) return;
    try {
      await desactivar.mutateAsync(p.id);
      notificar.exito('Producto eliminado');
    } catch (error) {
      notificar.error(error);
    }
  };

  const columnas: Columna<Producto>[] = [
    { titulo: 'Código', ocultarEnMovil: true, celda: (p) => <span className="codigo-barras">{p.codigo}</span> },
    {
      titulo: 'Producto',
      celda: (p) => (
        <div className="producto-con-foto">
          {p.imagen && <img className="miniatura-producto" src={p.imagen} alt="" loading="lazy" />}
          <div>
            <strong className="producto-nombre">{p.descripcion}</strong>
            <small className="producto-sub">{p.laboratorio.nombre}</small>
          </div>
        </div>
      ),
    },
    { titulo: 'Tipo', ocultarEnMovil: true, celda: (p) => p.tipo.nombre },
    { titulo: 'Presentación', ocultarEnMovil: true, celda: (p) => <span title={p.presentacion.nombre}>{p.presentacion.nombreCorto}</span> },
    {
      titulo: 'Precio',
      className: 'text-right',
      celda: (p) => (
        <>
          {p.precio}
          {p.precioUnidad && <small className="producto-sub" title="Precio por unidad suelta">unid. {p.precioUnidad}</small>}
        </>
      ),
    },
    {
      titulo: 'Stock',
      className: 'text-center',
      celda: (p) => (
        <button type="button" className="btn-enlace" title="Ver lotes" onClick={() => onVerLotes(p)}>
          <Stock cantidad={p.existencia} minimo={p.stockMinimo} porEnvase={p.unidadesPorEnvase} envase={p.presentacion.nombreCorto} />
        </button>
      ),
    },
    {
      titulo: 'Vence',
      className: 'text-center',
      celda: (p) => (
        <>
          <EtiquetaVencimiento fecha={p.proximoVencimiento} estado={p.alertaVencimiento ?? 'ok'} />
          {p.lotesConStock > 1 && <small className="mas-lotes hidden-xs" title="Lotes con stock"> +{p.lotesConStock - 1}</small>}
        </>
      ),
    },
    {
      titulo: 'Acciones',
      className: 'col-acciones',
      celda: (p: Producto) => (
        <BotonesFila
          nombre={p.descripcion}
          onEditar={onEditar ? () => onEditar(p) : undefined}
          onEliminar={onEditar ? () => eliminar(p) : undefined}
          deshabilitado={desactivar.isPending}
        >
          <BotonIcono icono="cubes" titulo={`Lotes de ${p.descripcion}`} color="orange" onClick={() => onVerLotes(p)} />
        </BotonesFila>
      ),
    },
  ];

  return (
    <TablaPaginada
      columnas={columnas}
      resultado={consulta.data}
      cargando={consulta.isFetching}
      error={consulta.isError ? consulta.error : null}
      claveFila={(p) => p.id}
      busqueda={busqueda}
      onBuscar={onBuscar}
      ocultarBuscador={ocultarBuscador}
      porPagina={parametros.porPagina}
      onCambiarPorPagina={onCambiarPorPagina}
      onCambiarPagina={onCambiarPagina}
    />
  );
}

function Stock({ cantidad, minimo, porEnvase, envase }: { cantidad: number; minimo: number; porEnvase: number; envase: string }) {
  const texto = textoStock(cantidad, porEnvase, envase);
  const detalle = porEnvase > 1 ? ` (${cantidad} unidades)` : '';
  if (cantidad === 0) return <span className="badge badge-danger" title="Agotado">0</span>;
  if (cantidad <= minimo) return <span className="badge badge-warning" title={`Stock bajo (mínimo ${minimo})${detalle}`}>{texto}</span>;
  return <span className="badge badge-success" title={detalle || undefined}>{texto}</span>;
}
