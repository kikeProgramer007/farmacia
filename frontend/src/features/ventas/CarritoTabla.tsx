import { useState, type Dispatch } from 'react';
import { formatearFecha } from '@/features/productos/fechas';
import { ControlCantidad } from '@/shared/ui/ControlCantidad';
import { calcularLinea, fraccionable, maximoLinea, precioLinea, type AccionCarrito, type LineaCarrito, type LineaProducto } from './carrito';
import { aMonto } from './dinero';
import { VisorImagen } from '@/shared/ui/VisorImagen';

interface Props {
  lineas: LineaCarrito[];
  despachar: Dispatch<AccionCarrito>;
}

export function CarritoTabla({ lineas, despachar }: Props) {
  const [foto, setFoto] = useState<{ src: string; titulo: string } | null>(null);
  if (lineas.length === 0) {
    return (
      <div className="carrito-vacio">
        <i className="ace-icon fa fa-shopping-cart" aria-hidden="true" />
        <p>Todavía no agregaste productos ni servicios.</p>
        <small>Escanea un código de barras, busca por nombre o elige un servicio.</small>
      </div>
    );
  }

  return (
    <div className="table-responsive">
      {foto && <VisorImagen src={foto.src} titulo={foto.titulo} onCerrar={() => setFoto(null)} />}
      <table className="table table-condensed tabla-carrito">
        <thead>
          <tr>
            <th>Producto / servicio</th>
            <th className="text-right">Precio</th>
            <th className="text-center">Cantidad</th>
            <th className="text-right">Descuento (Bs)</th>
            <th className="text-right">Importe</th>
            <th aria-label="Quitar" />
          </tr>
        </thead>
        <tbody>
          {lineas.map((l) => {
            const calculo = calcularLinea(l);
            const nombre = l.tipo === 'producto' ? l.producto.descripcion : l.servicio.nombre;
            const max = Math.max(1, maximoLinea(l, lineas));
            const errorPrecio = calculo.error === 'Ingresa el precio' || calculo.error === 'Precio no válido' ? calculo.error : null;
            const errorDescuento = errorPrecio ? null : calculo.error;
            return (
              <tr key={l.clave} className={l.tipo === 'producto' && l.lote.estado === 'por_vencer' ? 'linea-por-vencer' : undefined}>
                <td>
                  {l.tipo === 'producto' ? (
                    <div className="producto-con-foto">
                      {l.producto.imagen && (
                        <button type="button" className="miniatura-boton" title="Ver foto" onClick={() => setFoto({ src: l.producto.imagen!, titulo: l.producto.descripcion })}>
                          <img className="miniatura-producto miniatura-venta" src={l.producto.imagen} alt={`Foto de ${l.producto.descripcion}`} />
                        </button>
                      )}
                      <div>
                        <strong className="producto-nombre">{l.producto.descripcion}</strong>
                        <small className="producto-sub">{l.producto.presentacion}</small>
                        <SelectorFraccion linea={l} despachar={despachar} />
                        <SelectorLote linea={l} despachar={despachar} />
                      </div>
                    </div>
                  ) : (
                    <>
                      <strong className="producto-nombre"><i className="ace-icon fa fa-stethoscope blue" aria-hidden="true" /> {l.servicio.nombre}</strong>
                      <small className="producto-sub">Servicio</small>
                    </>
                  )}
                </td>
                <td className={`text-right${errorPrecio ? ' has-error' : ''}`}>
                  {l.tipo === 'producto' ? (
                    aMonto(precioLinea(l))
                  ) : (
                    <input
                      className="form-control input-sm text-right input-descuento"
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={`Precio de ${nombre}`}
                      value={l.precio}
                      autoFocus={l.precio === ''}
                      onChange={(e) => despachar({ tipo: 'precio', clave: l.clave, precio: e.target.value })}
                    />
                  )}
                  {errorPrecio && <small className="help-block">{errorPrecio}</small>}
                </td>
                <td className="text-center">
                  <ControlCantidad
                    valor={l.cantidad}
                    max={max}
                    etiqueta={`Cantidad de ${nombre}`}
                    onCambiar={(v) => v !== '' && despachar({ tipo: 'cantidad', clave: l.clave, cantidad: v })}
                  />
                  {l.tipo === 'producto' && l.cantidad >= max && <small className="text-muted">Máx. de este lote</small>}
                  {l.tipo === 'producto' && !l.fraccion && l.producto.unidadesPorEnvase > 1 && (
                    <small className="text-muted equivalencia">= {l.cantidad * l.producto.unidadesPorEnvase} unid.</small>
                  )}
                </td>
                <td className={`text-right${errorDescuento ? ' has-error' : ''}`}>
                  <input
                    className="form-control input-sm text-right input-descuento"
                    inputMode="decimal"
                    placeholder="0.00"
                    aria-label={`Descuento de ${nombre}`}
                    value={l.descuento}
                    onChange={(e) => despachar({ tipo: 'descuento', clave: l.clave, descuento: e.target.value })}
                  />
                  {errorDescuento && <small className="help-block">{errorDescuento}</small>}
                </td>
                <td className="text-right importe-linea">{aMonto(calculo.total)}</td>
                <td className="text-center">
                  <button type="button" className="btn-icono red" title="Quitar" aria-label={`Quitar ${nombre}`}
                    onClick={() => despachar({ tipo: 'quitar', clave: l.clave })}>
                    <i className="ace-icon fa fa-times bigger-130" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Envase completo o unidad suelta (solo si el producto se vende suelto).
function SelectorFraccion({ linea, despachar }: { linea: LineaProducto; despachar: Dispatch<AccionCarrito> }) {
  if (!fraccionable(linea.producto)) return null;
  const opcion = (fraccion: boolean, texto: string) => (
    <button
      type="button"
      className={`btn btn-minier ${linea.fraccion === fraccion ? 'btn-primary' : 'btn-white'}`}
      aria-pressed={linea.fraccion === fraccion}
      onClick={() => despachar({ tipo: 'cambiarFraccion', clave: linea.clave, fraccion })}
    >
      {texto}
    </button>
  );
  return (
    <span className="btn-group selector-fraccion" role="group" aria-label={`Vender ${linea.producto.descripcion} por`}>
      {opcion(false, `${linea.producto.presentacion} x${linea.producto.unidadesPorEnvase}`)}
      {opcion(true, 'Unidad')}
    </span>
  );
}

// Vencimiento del lote de la línea; si el producto tiene varios lotes, se puede cambiar.
function SelectorLote({ linea, despachar }: { linea: Extract<LineaCarrito, { tipo: 'producto' }>; despachar: Dispatch<AccionCarrito> }) {
  const vendibles = linea.producto.lotes.filter((l) => l.estado !== 'vencido');
  const texto = (v: string | null) => (v ? `Vence ${formatearFecha(v)}` : 'No vence');
  const clase = `lote-linea lote-${linea.lote.estado}`;
  if (vendibles.length <= 1) {
    return <span className={clase}>{texto(linea.lote.vencimiento)}{linea.lote.estado === 'por_vencer' && ' · por vencer'}</span>;
  }
  return (
    <select
      className={`${clase} form-control input-sm`}
      aria-label={`Lote de ${linea.producto.descripcion}`}
      value={linea.lote.id}
      onChange={(e) => despachar({ tipo: 'cambiarLote', clave: linea.clave, loteId: Number(e.target.value) })}
    >
      {vendibles.map((l) => (
        <option key={l.id} value={l.id}>
          {texto(l.vencimiento)} · {l.existencia} unid.{l.estado === 'por_vencer' ? ' · por vencer' : ''}
        </option>
      ))}
    </select>
  );
}
