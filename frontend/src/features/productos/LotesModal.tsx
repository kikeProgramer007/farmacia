import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/ui/Campo';
import { Modal } from '@/shared/ui/Modal';
import { notificar } from '@/shared/lib/notificar';
import { useAjustarStock } from './hooks';
import type { Producto } from './types';

const schema = z.object({
  cantidad: z.string().trim().regex(/^-?\d+$/, 'Ingresa un número entero').refine((v) => Number(v) !== 0, 'La cantidad no puede ser 0'),
  motivo: z.string().trim().min(5, 'Explica el motivo (mínimo 5 caracteres)').max(200),
});

const FORM_ID = 'form-ajuste-stock';

// Corrige el stock del producto (rotura, conteo físico). Positivo suma, negativo resta.
export function AjusteStockModal({ producto, onCerrar }: { producto: Producto; onCerrar: () => void }) {
  const ajustar = useAjustarStock(producto.id);
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: { cantidad: '', motivo: '' } });

  const enviar = handleSubmit(async (f) => {
    try {
      await ajustar.mutateAsync({ cantidad: Number(f.cantidad), motivo: f.motivo.trim() });
      notificar.exito('Stock actualizado');
      onCerrar();
    } catch (error) {
      notificar.error(error);
    }
  });

  return (
    <Modal abierto tamano="sm" icono="sliders" titulo="Ajuste" ocupado={ajustar.isPending} onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={ajustar.isPending}>Cancelar</button>
          <button type="submit" form={FORM_ID} className="btn btn-sm btn-primary" disabled={ajustar.isPending}>
            <i className="ace-icon fa fa-check" aria-hidden="true" /> Guardar
          </button>
        </>
      }>
      <form id={FORM_ID} onSubmit={(e) => void enviar(e)}>
        <p>
          <strong>{producto.descripcion}</strong>
          <br />
          Stock actual: <strong>{producto.existencia}</strong> unidades
        </p>
        <p className="text-muted" style={{ marginTop: 0 }}>
          Usa <strong>Ajuste</strong> solo para corregir (rotura, conteo). Si llegó mercadería nueva, usa <strong>Ingreso de stock</strong>.
        </p>
        <Campo id="ajuste-cantidad" etiqueta="Cantidad (negativo resta)" error={errors.cantidad?.message}>
          <input id="ajuste-cantidad" className="form-control" inputMode="numeric" placeholder="-2" {...register('cantidad')} />
        </Campo>
        <Campo id="ajuste-motivo" etiqueta="Motivo" error={errors.motivo?.message}>
          <input id="ajuste-motivo" className="form-control" maxLength={200} placeholder="Rotura, conteo físico…" {...register('motivo')} />
        </Campo>
      </form>
    </Modal>
  );
}
