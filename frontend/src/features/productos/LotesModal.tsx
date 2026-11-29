import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '@/shared/ui/Modal';
import { Campo } from '@/shared/ui/Campo';
import { notificar } from '@/shared/lib/notificar';
import { aplicarErroresDelServidor, mensajeDeError } from '@/shared/lib/errores';
import { useAjustarLote, useLotes } from './hooks';
import { EtiquetaVencimiento } from './EtiquetaVencimiento';
import { textoStock } from './fechas';
import { ControlCantidad } from '@/shared/ui/ControlCantidad';
import type { Lote, Producto } from './types';

// Lotes con stock de un producto (el que vence primero arriba) y ajuste de cada uno.
export function LotesModal({ producto, puedeAjustar, onCerrar }: { producto: Producto; puedeAjustar: boolean; onCerrar: () => void }) {
  const { data: lotes, isLoading, error } = useLotes(producto.id);
  const [ajustando, setAjustando] = useState<Lote | null>(null);

  return (
    <>
      <Modal abierto tamano="lg" icono="cubes" titulo={`Lotes de ${producto.descripcion}`} onCerrar={onCerrar}
        pie={<button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>Cerrar</button>}>
        <p className="text-muted">
          Stock total: <strong>{textoStock(producto.existencia, producto.unidadesPorEnvase, producto.presentacion.nombreCorto)}</strong>
          {producto.unidadesPorEnvase > 1 && <> ({producto.existencia} unidades, {producto.unidadesPorEnvase} por envase)</>} · se vende primero el lote que vence antes.
        </p>
        {isLoading && <p className="text-muted"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Cargando…</p>}
        {error && <div className="alert alert-danger alerta-compacta">{mensajeDeError(error)}</div>}
        {lotes && lotes.length === 0 && <div className="alert alert-info alerta-compacta">Este producto no tiene stock. Regístralo en Compras.</div>}
        {lotes && lotes.length > 0 && (
          <div className="table-responsive">
            <table className="table table-striped table-bordered table-condensed tabla-lotes">
              <thead>
                <tr>
                  <th>Vence</th>
                  <th className="text-right">Saldo</th>
                  <th className="hidden-xs">Lote</th>
                  <th className="text-right hidden-xs">{producto.unidadesPorEnvase > 1 ? 'Costo/unid.' : 'Costo'}</th>
                  <th>Ingreso</th>
                  {puedeAjustar && <th className="col-acciones">Ajustar</th>}
                </tr>
              </thead>
              <tbody>
                {lotes.map((l) => (
                  <tr key={l.id} className={l.estado === 'vencido' ? 'fila-vencida' : l.estado === 'por_vencer' ? 'fila-por-vencer' : undefined}>
                    <td><EtiquetaVencimiento fecha={l.vencimiento} estado={l.estado} /></td>
                    <td className="text-right"><strong>{l.existencia}</strong><small className="text-muted"> / {l.cantidadInicial}</small></td>
                    <td className="hidden-xs">{l.numero || '—'}</td>
                    <td className="text-right hidden-xs">{l.costo}</td>
                    <td>
                      {l.compra ? (
                        <span title={l.compra.documento ? `Factura ${l.compra.documento}` : undefined}>
                          Compra N° {String(l.compra.id).padStart(5, '0')}{l.compra.proveedor && <small className="producto-sub">{l.compra.proveedor}</small>}
                        </span>
                      ) : (
                        <span className="text-muted">Stock inicial</span>
                      )}
                    </td>
                    {puedeAjustar && (
                      <td className="col-acciones">
                        <button type="button" className="btn btn-minier btn-white btn-primary" onClick={() => setAjustando(l)}>
                          <i className="ace-icon fa fa-sliders" aria-hidden="true" /> Ajustar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
      {ajustando && <AjusteModal productoId={producto.id} lote={ajustando} onCerrar={() => setAjustando(null)} />}
    </>
  );
}

const FORM_ID = 'form-ajuste-lote';

const ajusteSchema = z.object({
  operacion: z.enum(['restar', 'sumar']),
  cantidad: z.string().trim().regex(/^[1-9]\d*$/, 'Ingresa una cantidad (1 o más)'),
  motivo: z.string().trim().min(5, 'Explica el motivo (mínimo 5 caracteres)').max(200, 'Máximo 200 caracteres'),
});
type AjusteForm = z.infer<typeof ajusteSchema>;

const MOTIVOS = ['Rotura o daño', 'Vencido, retirado de estantería', 'Corrección por conteo físico', 'Devolución al proveedor'];

function AjusteModal({ productoId, lote, onCerrar }: { productoId: number; lote: Lote; onCerrar: () => void }) {
  const ajustar = useAjustarLote(productoId);
  const { register, handleSubmit, setError, setValue, control, formState: { errors } } = useForm<AjusteForm>({
    resolver: zodResolver(ajusteSchema),
    defaultValues: { operacion: 'restar', cantidad: '1', motivo: '' },
  });

  const enviar = handleSubmit(async (f) => {
    const cantidad = Number(f.cantidad) * (f.operacion === 'restar' ? -1 : 1);
    try {
      await ajustar.mutateAsync({ loteId: lote.id, cantidad, motivo: f.motivo });
      notificar.exito('Stock ajustado');
      onCerrar();
    } catch (error) {
      const mensaje = aplicarErroresDelServidor(error, setError, ['cantidad', 'motivo']);
      if (mensaje !== 'Revisa los campos marcados') notificar.error(mensaje);
    }
  });

  return (
    <Modal abierto tamano="sm" icono="sliders" titulo="Ajustar stock del lote" ocupado={ajustar.isPending} onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={ajustar.isPending}>Cancelar</button>
          <button type="submit" form={FORM_ID} className="btn btn-sm btn-primary" disabled={ajustar.isPending}>
            <i className={`ace-icon fa ${ajustar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Ajustar
          </button>
        </>
      }>
      <p className="text-muted">
        Saldo actual: <strong>{lote.existencia}</strong>
        {lote.vencimiento && <> · vence <EtiquetaVencimiento fecha={lote.vencimiento} estado={lote.estado} /></>}
      </p>
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <div className="row">
          <div className="col-xs-6">
            <Campo id="operacion" etiqueta="Operación">
              <select id="operacion" className="form-control" {...register('operacion')}>
                <option value="restar">Restar</option>
                <option value="sumar">Sumar</option>
              </select>
            </Campo>
          </div>
          <div className="col-xs-6">
            <Campo id="cantidad-ajuste" etiqueta="Cantidad" error={errors.cantidad?.message}>
              <Controller control={control} name="cantidad" render={({ field, fieldState }) => (
                <ControlCantidad id="cantidad-ajuste" etiqueta="Cantidad a ajustar" ancho="bloque" invalido={fieldState.invalid}
                  valor={field.value === '' ? '' : Number(field.value)} onCambiar={(v) => field.onChange(String(v))} />
              )} />
            </Campo>
          </div>
        </div>
        <Campo id="motivo-ajuste" etiqueta="Motivo" error={errors.motivo?.message}>
          <input id="motivo-ajuste" className="form-control" list="motivos-ajuste" placeholder="Ej: rotura de frasco" {...register('motivo')} />
          <datalist id="motivos-ajuste">{MOTIVOS.map((m) => <option key={m} value={m} />)}</datalist>
        </Campo>
        <div className="motivos-rapidos">
          {MOTIVOS.map((m) => (
            <button key={m} type="button" className="btn btn-minier btn-light" onClick={() => setValue('motivo', m, { shouldValidate: true })}>{m}</button>
          ))}
        </div>
      </form>
    </Modal>
  );
}
