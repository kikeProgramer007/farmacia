import { useState } from 'react';
import { Link } from 'react-router';
import { Widget } from '@/shared/ui/Widget';
import { notificar } from '@/shared/lib/notificar';
import { mensajeDeError } from '@/shared/lib/errores';
import { BuscadorProductosCompra } from './BuscadorProductosCompra';
import { ControlCantidad } from '@/shared/ui/ControlCantidad';
import { textoStock } from '@/features/productos/fechas';
import { useRegistrarCompra } from './hooks';
import { SelectorProveedor } from '@/features/proveedores/SelectorProveedor';
import type { ItemCompraPayload, ProductoCompra } from './types';

interface Linea {
  clave: number;
  producto: ProductoCompra;
  cantidad: string;
  costo: string;
  vence: boolean;
  vencimiento: string;
  numero: string;
  precioVenta: string;
}

const MONTO = /^\d{1,8}(\.\d{1,2})?$/;

function erroresDe(l: Linea) {
  return {
    cantidad: !/^[1-9]\d*$/.test(l.cantidad.trim()),
    costo: l.costo.trim() !== '' && !MONTO.test(l.costo.trim()),
    vencimiento: l.vence && !/^\d{4}-\d{2}-\d{2}$/.test(l.vencimiento),
    precioVenta: !MONTO.test(l.precioVenta.trim()) || Number(l.precioVenta) <= 0,
  };
}

const aCentavos = (v: string) => Math.round(Number(v || 0) * 100);
const aMonto = (c: number) => (c / 100).toFixed(2);

// Registrar mercadería que llegó: cada línea crea un lote con su vencimiento y costo.
export function NuevaCompraPage() {
  const [proveedorId, setProveedorId] = useState<number | null>(null);
  const [documento, setDocumento] = useState('');
  const [observacion, setObservacion] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [intentado, setIntentado] = useState(false);
  const [siguiente, setSiguiente] = useState(1);
  const registrar = useRegistrarCompra();

  const agregar = (producto: ProductoCompra) => {
    setLineas((ls) => [
      ...ls,
      { clave: siguiente, producto, cantidad: '1', costo: '', vence: true, vencimiento: '', numero: '', precioVenta: producto.precio },
    ]);
    setSiguiente((n) => n + 1);
    // Foco en la cantidad de la línea nueva
    setTimeout(() => document.getElementById(`cantidad-${siguiente}`)?.focus(), 50);
  };
  const cambiar = (clave: number, cambios: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  const quitar = (clave: number) => setLineas((ls) => ls.filter((l) => l.clave !== clave));

  const total = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * aCentavos(l.costo), 0);
  const conErrores = lineas.some((l) => Object.values(erroresDe(l)).some(Boolean));

  const guardar = async () => {
    setIntentado(true);
    if (lineas.length === 0) return notificar.error('Agrega al menos un producto');
    if (conErrores) return notificar.error('Revisa los campos marcados en rojo');
    const items: ItemCompraPayload[] = lineas.map((l) => ({
      productoId: l.producto.id,
      cantidad: Number(l.cantidad),
      costo: l.costo.trim() || '0',
      vencimiento: l.vence ? l.vencimiento : null,
      numero: l.numero.trim(),
      precioVenta: l.precioVenta.trim() !== l.producto.precio ? l.precioVenta.trim() : null,
    }));
    try {
      const compra = await registrar.mutateAsync({ proveedorId, documento: documento.trim(), observacion: observacion.trim(), items });
      notificar.exito(`Compra N° ${String(compra.id).padStart(5, '0')} registrada. El stock ya está disponible para la venta.`);
      setLineas([]);
      setDocumento('');
      setObservacion('');
      setIntentado(false);
    } catch (error) {
      notificar.error(mensajeDeError(error));
    }
  };

  return (
    <>
      <Widget titulo="Datos de la compra" icono="truck" acciones={<Link to="/compras" className="btn-enlace"><i className="ace-icon fa fa-list" aria-hidden="true" /> Ver compras</Link>}>
        <div className="row datos-compra">
          <div className="col-sm-5">
            <div className="form-group form-group-sm">
              <label htmlFor="proveedor">Proveedor</label>
              <SelectorProveedor id="proveedor" valor={proveedorId} onCambiar={setProveedorId} />
            </div>
          </div>
          <div className="col-sm-3">
            <div className="form-group form-group-sm">
              <label htmlFor="documento">N° factura / nota</label>
              <input id="documento" className="form-control" maxLength={50} value={documento} onChange={(e) => setDocumento(e.target.value)} />
            </div>
          </div>
          <div className="col-sm-4">
            <div className="form-group form-group-sm">
              <label htmlFor="observacion">Observación</label>
              <input id="observacion" className="form-control" maxLength={300} placeholder="Opcional" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
            </div>
          </div>
        </div>
      </Widget>

      <Widget titulo="Productos que llegaron" icono="cubes" sinRelleno>
        <div className="padding-buscador"><BuscadorProductosCompra onAgregar={agregar} /></div>
        {lineas.length === 0 ? (
          <p className="carrito-vacio text-muted">
            <i className="ace-icon fa fa-truck bigger-200" aria-hidden="true" /><br />
            Busca cada producto que llegó y completa cantidad, costo y vencimiento.
          </p>
        ) : (
          <div className="table-responsive">
            <table className="table table-bordered table-condensed tabla-compra">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="col-cant">Envases</th>
                  <th className="col-monto">Costo por envase</th>
                  <th className="col-vence">Vencimiento</th>
                  <th className="col-lote">N° lote</th>
                  <th className="col-monto">Precio venta</th>
                  <th className="text-right">Subtotal</th>
                  <th className="col-quitar"><span className="sr-only">Quitar</span></th>
                </tr>
              </thead>
              <tbody>
                {lineas.map((l) => {
                  const e = intentado ? erroresDe(l) : { cantidad: false, costo: false, vencimiento: false, precioVenta: false };
                  return (
                    <tr key={l.clave}>
                      <td>
                        <strong className="producto-nombre">{l.producto.descripcion}</strong>
                        <small className="producto-sub">
                          {l.producto.presentacion}
                          {l.producto.unidadesPorEnvase > 1 && ` x${l.producto.unidadesPorEnvase}`} · stock {textoStock(l.producto.existencia, l.producto.unidadesPorEnvase, l.producto.presentacion)}
                        </small>
                      </td>
                      <td className={e.cantidad ? 'has-error' : undefined}>
                        <ControlCantidad id={`cantidad-${l.clave}`} etiqueta="Cantidad" invalido={e.cantidad}
                          valor={l.cantidad === '' ? '' : Number(l.cantidad)} onCambiar={(v) => cambiar(l.clave, { cantidad: String(v) })} />
                        {l.producto.unidadesPorEnvase > 1 && (
                          <small className="text-muted equivalencia">= {(Number(l.cantidad) || 0) * l.producto.unidadesPorEnvase} unid.</small>
                        )}
                      </td>
                      <td className={e.costo ? 'has-error' : undefined}>
                        <input className="form-control input-sm" inputMode="decimal" placeholder="0.00" aria-label="Costo unitario"
                          value={l.costo} onChange={(ev) => cambiar(l.clave, { costo: ev.target.value })} />
                      </td>
                      <td className={e.vencimiento ? 'has-error' : undefined}>
                        <div className="vence-celda">
                          <input type="date" className="form-control input-sm" aria-label="Vencimiento" disabled={!l.vence}
                            value={l.vencimiento} onChange={(ev) => cambiar(l.clave, { vencimiento: ev.target.value })} />
                          <label className="no-vence" title="Marcar si el producto no vence">
                            <input type="checkbox" checked={!l.vence} onChange={(ev) => cambiar(l.clave, { vence: !ev.target.checked, vencimiento: '' })} /> No vence
                          </label>
                        </div>
                      </td>
                      <td>
                        <input className="form-control input-sm" maxLength={50} placeholder="Opcional" aria-label="Número de lote"
                          value={l.numero} onChange={(ev) => cambiar(l.clave, { numero: ev.target.value })} />
                      </td>
                      <td className={e.precioVenta ? 'has-error' : undefined}>
                        <input className="form-control input-sm" inputMode="decimal" aria-label="Precio de venta" title="Si lo cambias, se actualiza el precio del producto"
                          value={l.precioVenta} onChange={(ev) => cambiar(l.clave, { precioVenta: ev.target.value })} />
                      </td>
                      <td className="text-right">{aMonto((Number(l.cantidad) || 0) * aCentavos(l.costo))}</td>
                      <td className="col-quitar">
                        <button type="button" className="btn-icono red" title="Quitar" aria-label={`Quitar ${l.producto.descripcion}`} onClick={() => quitar(l.clave)}>
                          <i className="ace-icon fa fa-times bigger-120" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="fila-total">
                  <td colSpan={6}>Total de la compra</td>
                  <td className="text-right">Bs {aMonto(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="pie-compra">
          <span className="text-muted">
            <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> Si cambias el precio de venta, se actualiza en el producto.
          </span>
          <button type="button" className="btn btn-sm btn-success" disabled={registrar.isPending || lineas.length === 0} onClick={() => void guardar()}>
            <i className={`ace-icon fa ${registrar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Registrar compra
          </button>
        </div>
      </Widget>
    </>
  );
}
