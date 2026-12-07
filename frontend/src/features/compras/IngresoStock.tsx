import { useMemo, useState } from 'react';
import { Modal } from '@/shared/ui/Modal';
import { Tooltip } from '@/shared/ui/Tooltip';
import { notificar } from '@/shared/lib/notificar';
import { reproducirSonido } from '@/shared/lib/sonidos';
import { BuscadorProductosCompra } from './BuscadorProductosCompra';
import { ControlCantidad } from '@/shared/ui/ControlCantidad';
import { InputMonto } from '@/shared/ui/InputMonto';
import { CampoFecha } from '@/shared/ui/CampoFecha';
import { hoyISO } from '@/features/ventas/fechas';
import { useRegistrarCompra } from './hooks';
import type { ItemCompraPayload, ProductoCompra } from './types';

interface Linea {
  clave: number;
  producto: ProductoCompra;
  cantidad: string;
  costo: string;
  /** true = este lote controla vencimiento */
  vence: boolean;
  vencimiento: string;
  fabricado: string;
  comprado: string;
}

const MONTO = /^\d{1,8}(\.\d{1,2})?$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function erroresDe(l: Linea) {
  return {
    cantidad: !/^[1-9]\d*$/.test(l.cantidad.trim()),
    costo: l.costo.trim() !== '' && !MONTO.test(l.costo.trim()),
    vencimiento: l.vence && !ISO.test(l.vencimiento),
    comprado: !ISO.test(l.comprado),
    fabricado: l.fabricado.trim() !== '' && !ISO.test(l.fabricado),
  };
}

const aCentavos = (v: string) => Math.round(Number(v || 0) * 100);
const aMonto = (c: number) => (c / 100).toFixed(2);

/**
 * Modal de ingreso masivo de stock.
 * Cada fila es un ingreso/lote: cantidad, precio compra, vence, fabricado, comprado.
 * No cambia el precio de venta del catálogo. Sin proveedor ni factura: eso va en Nueva compra.
 */
export function IngresoStockModal({ onCerrar }: { onCerrar: () => void }) {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [intentado, setIntentado] = useState(false);
  const [siguiente, setSiguiente] = useState(1);
  const registrar = useRegistrarCompra();

  const agregar = (producto: ProductoCompra) => {
    reproducirSonido('venta');
    // Siempre una fila nueva: otro ingreso = otro lote (otra fecha de vencimiento).
    const costo = producto.precioCompra;
    const clave = siguiente;
    setLineas((ls) => [
      ...ls,
      {
        clave,
        producto,
        cantidad: '1',
        costo: costo === '0.00' ? '' : costo,
        vence: true,
        vencimiento: '',
        fabricado: '',
        comprado: hoyISO(),
      },
    ]);
    setSiguiente((n) => n + 1);
    setTimeout(() => document.getElementById(`stock-cant-${clave}`)?.focus(), 50);
  };

  const cambiar = (clave: number, cambios: Partial<Linea>) =>
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  const quitar = (clave: number) => setLineas((ls) => ls.filter((l) => l.clave !== clave));

  const resumen = useMemo(() => {
    const unidades = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0), 0);
    const total = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * aCentavos(l.costo), 0);
    return { productos: lineas.length, unidades, total };
  }, [lineas]);

  const conErrores = lineas.some((l) => Object.values(erroresDe(l)).some(Boolean));

  const intentarCerrar = async () => {
    if (registrar.isPending) return;
    if (lineas.length && !(await notificar.confirmar('¿Cerrar sin guardar?', 'Se perderá el ingreso de stock que armaste.', 'Sí, cerrar'))) return;
    onCerrar();
  };

  const guardar = async () => {
    setIntentado(true);
    if (lineas.length === 0) return notificar.error('Agrega al menos un producto');
    if (conErrores) return notificar.error('Revisa los campos marcados en rojo');

    const items: ItemCompraPayload[] = lineas.map((l) => ({
      productoId: l.producto.id,
      cantidad: Number(l.cantidad),
      costo: l.costo.trim() || '0',
      vencimiento: l.vence ? l.vencimiento : null,
      fabricado: l.fabricado.trim() || null,
      comprado: l.comprado,
    }));

    try {
      const compra = await registrar.mutateAsync({
        proveedorId: null,
        documento: '',
        observacion: 'Ingreso de stock',
        items,
      });
      notificar.exito(
        `Stock actualizado: ${resumen.unidades} unid. en ${resumen.productos} línea${resumen.productos === 1 ? '' : 's'}. Registro N° ${String(compra.id).padStart(5, '0')}.`,
      );
      onCerrar();
    } catch (error) {
      notificar.error(error);
    }
  };

  return (
    <Modal
      abierto
      tamano="full"
      icono="cubes"
      titulo="Ingreso de stock"
      onCerrar={() => void intentarCerrar()}
      ocupado={registrar.isPending}
      classNameDialogo="modal-ingreso-stock"
      pie={
        <div className="ingreso-stock-pie">
          <span className="text-muted">
            {lineas.length === 0
              ? 'Cada fila: cantidad, costo, vence, fabricado y comprado.'
              : `${resumen.productos} producto${resumen.productos === 1 ? '' : 's'} · ${resumen.unidades} unid. · Bs ${aMonto(resumen.total)}`}
          </span>
          <div className="ingreso-stock-acciones">
            <button type="button" className="btn btn-default" disabled={registrar.isPending} onClick={() => void intentarCerrar()}>
              Cancelar
            </button>
            <button type="button" className="btn btn-success" disabled={registrar.isPending || lineas.length === 0} onClick={() => void guardar()}>
              <i className={`ace-icon fa ${registrar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Guardar ingreso
            </button>
          </div>
        </div>
      }
    >
      <p className="ingreso-stock-ayuda text-muted">
        Reponer mercadería con fechas de lote. Si tienes proveedor o factura, usa <strong>Nueva compra</strong>. El mismo producto puede repetirse con otro vencimiento.
      </p>

      <div className="padding-buscador ingreso-stock-buscador">
        <BuscadorProductosCompra onAgregar={agregar} proveedorId={null} />
      </div>

      {lineas.length === 0 ? (
        <p className="carrito-vacio text-muted ingreso-stock-vacio">
          <i className="ace-icon fa fa-barcode bigger-200" aria-hidden="true" /><br />
          Escanea o escribe el producto. Puedes cargar muchos lotes y guardar todo junto.
        </p>
      ) : (
        <div className="table-responsive ingreso-stock-tabla">
          <table className="table table-bordered table-condensed tabla-compra tabla-ingreso-stock">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="col-cant">Cantidad</th>
                <th className="col-monto">P. compra</th>
                <th className="col-vence">Vence</th>
                <th className="col-vence">Fabricado</th>
                <th className="col-vence">Comprado</th>
                <th className="col-subtotal text-right">Subtotal</th>
                <th className="col-quitar"><span className="sr-only">Quitar</span></th>
              </tr>
            </thead>
            <tbody>
              {lineas.map((l) => {
                const e = intentado
                  ? erroresDe(l)
                  : { cantidad: false, costo: false, vencimiento: false, comprado: false, fabricado: false };
                const cant = Number(l.cantidad) || 0;
                return (
                  <tr key={l.clave}>
                    <td>
                      <div className="celda-producto">
                        <span className="resultado-foto foto-chica" aria-hidden="true">
                          {l.producto.imagen ? <img src={l.producto.imagen} alt="" /> : <i className="ace-icon fa fa-medkit" />}
                        </span>
                        <span>
                          <strong className="producto-nombre">{l.producto.descripcion}</strong>
                          <small className="producto-sub">
                            <span className="resultado-codigo">{l.producto.codigo}</span>
                            {l.producto.presentacion && <> · {l.producto.presentacion}</>}
                            {l.producto.laboratorio && (
                              <> · <span className="resultado-lab">{l.producto.laboratorio}</span></>
                            )}
                            {' · '}stock {l.producto.existencia} · PVP Bs {l.producto.precio}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td className={e.cantidad ? 'has-error' : undefined}>
                      <ControlCantidad
                        id={`stock-cant-${l.clave}`}
                        etiqueta="Cantidad"
                        invalido={e.cantidad}
                        valor={l.cantidad === '' ? '' : Number(l.cantidad)}
                        onCambiar={(v) => cambiar(l.clave, { cantidad: String(v) })}
                      />
                    </td>
                    <td className={e.costo ? 'has-error' : undefined}>
                      <InputMonto
                        className="form-control input-sm"
                        placeholder="0.00"
                        aria-label="Precio de compra"
                        value={l.costo}
                        onChange={(ev) => cambiar(l.clave, { costo: ev.target.value })}
                      />
                    </td>
                    <td className={e.vencimiento ? 'has-error' : undefined}>
                      <div className="vence-celda">
                        <CampoFecha
                          tamano="sm"
                          ariaLabel="Vencimiento"
                          disabled={!l.vence}
                          valor={l.vencimiento}
                          onCambiar={(v) => cambiar(l.clave, { vencimiento: v })}
                        />
                        <label className="no-vence" title="Marcar si este ingreso no controla vencimiento">
                          <input
                            type="checkbox"
                            checked={!l.vence}
                            onChange={(ev) => cambiar(l.clave, { vence: !ev.target.checked, vencimiento: '' })}
                          />{' '}
                          No vence
                        </label>
                      </div>
                    </td>
                    <td className={e.fabricado ? 'has-error' : undefined}>
                      <CampoFecha
                        tamano="sm"
                        ariaLabel="Fabricado"
                        valor={l.fabricado}
                        onCambiar={(v) => cambiar(l.clave, { fabricado: v })}
                      />
                    </td>
                    <td className={e.comprado ? 'has-error' : undefined}>
                      <CampoFecha
                        tamano="sm"
                        ariaLabel="Comprado"
                        permitirVacio={false}
                        valor={l.comprado}
                        onCambiar={(v) => cambiar(l.clave, { comprado: v })}
                      />
                    </td>
                    <td className="text-right col-subtotal">{aMonto(cant * aCentavos(l.costo))}</td>
                    <td className="col-quitar">
                      <Tooltip texto={`Quitar ${l.producto.descripcion}`} posicion="left" tono="error">
                        <button type="button" className="btn-icono red" aria-label={`Quitar ${l.producto.descripcion}`} onClick={() => quitar(l.clave)}>
                          <i className="ace-icon fa fa-times bigger-120" aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
