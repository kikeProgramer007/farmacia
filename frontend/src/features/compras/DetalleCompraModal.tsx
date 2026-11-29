import { useState } from 'react';
import { Modal } from '@/shared/ui/Modal';
import { useAuth } from '@/features/auth/AuthContext';
import { mensajeDeError } from '@/shared/lib/errores';
import { formatearFecha } from '@/features/productos/fechas';
import { formatearFechaHora } from '@/features/ventas/fechas';
import { useCompra } from './hooks';
import { AnularCompraModal } from './AnularCompraModal';

// Detalle de una compra. El administrador puede anularla si todavía no se vendió nada de ella.
export function DetalleCompraModal({ compraId, onCerrar }: { compraId: number; onCerrar: () => void }) {
  const { data: compra, isLoading, error } = useCompra(compraId);
  const { usuario } = useAuth();
  const [anulando, setAnulando] = useState(false);
  const numero = String(compraId).padStart(5, '0');

  return (
    <>
    <Modal abierto tamano="lg" icono="truck" titulo={`Compra N° ${numero}`} onCerrar={onCerrar}
      pie={
        <>
          {usuario?.esAdmin && compra && !compra.anulacion && (
            <button type="button" className="btn btn-sm btn-danger pull-left" onClick={() => setAnulando(true)}>
              <i className="ace-icon fa fa-ban" aria-hidden="true" /> Anular compra
            </button>
          )}
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>
        </>
      }>
      {isLoading && <p className="text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>}
      {error && <div className="alert alert-danger alerta-compacta">{mensajeDeError(error)}</div>}
      {compra && (
        <>
          {compra.anulacion && (
            <div className="alert alert-danger alerta-compacta aviso-anulada">
              <strong><i className="ace-icon fa fa-ban" aria-hidden="true" /> Compra anulada</strong> el {formatearFechaHora(compra.anulacion.fecha)}
              {compra.anulacion.usuario && <> por {compra.anulacion.usuario.nombre}</>}. Motivo: {compra.anulacion.motivo}
            </div>
          )}
          <dl className="datos-venta">
            <div><dt>Fecha</dt><dd>{formatearFechaHora(compra.fecha)}</dd></div>
            <div><dt>Proveedor</dt><dd>{compra.proveedor?.nombre ?? '—'}</dd></div>
            <div><dt>Factura / nota</dt><dd>{compra.documento || '—'}</dd></div>
            <div><dt>Registró</dt><dd>{compra.usuario.nombre}</dd></div>
          </dl>
          {compra.observacion && <p className="text-muted">{compra.observacion}</p>}
          <div className="table-responsive">
            <table className="table table-condensed">
              <thead>
                <tr><th>Producto</th><th className="hidden-xs">Lote</th><th>Vence</th><th className="text-right">Cant.</th><th className="text-right">Costo</th><th className="text-right">Subtotal</th></tr>
              </thead>
              <tbody>
                {compra.items.map((i) => (
                  <tr key={i.loteId}>
                    <td><strong className="producto-nombre">{i.producto.descripcion}</strong><small className="producto-sub">{i.producto.presentacion}</small></td>
                    <td className="hidden-xs">{i.numero || '—'}</td>
                    <td>{i.vencimiento ? formatearFecha(i.vencimiento) : 'No vence'}</td>
                    <td className="text-right">
                      {i.cantidad}
                      {i.unidadesPorEnvase > 1 && <small className="text-muted"> ({i.unidades} u.)</small>}
                      {i.existencia !== i.unidades && <small className="text-muted" title="Unidades que quedan de este lote"> · quedan {i.existencia}</small>}
                    </td>
                    <td className="text-right">{i.costo}</td>
                    <td className="text-right">{i.subtotal}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="fila-total"><td colSpan={5}>Total</td><td className="text-right">Bs {compra.total}</td></tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </Modal>
    {anulando && <AnularCompraModal compraId={compraId} onCerrar={() => setAnulando(false)} />}
    </>
  );
}
