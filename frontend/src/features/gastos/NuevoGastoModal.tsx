import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/ui/Campo';
import { InputMonto } from '@/shared/ui/InputMonto';
import { Modal } from '@/shared/ui/Modal';
import { BotonesModal } from '@/shared/ui/BotonesModal';
import { SelectBuscador } from '@/shared/ui/SelectBuscador';
import { notificar } from '@/shared/lib/notificar';
import { marcarErroresDeCampos } from '@/shared/lib/errores';
import { useTurnoActual } from '@/features/caja/turnos';
import { NOMBRE_METODO, useCategoriasGasto, useRegistrarGasto, type MetodoGasto } from './api';

const FORM_ID = 'form-nuevo-gasto';
const CAMPOS = ['categoriaId', 'descripcion', 'monto', 'metodo', 'comprobante'] as const;

const schema = z.object({
  categoriaId: z.number({ error: 'Elige la categoría' }).int().min(1, 'Elige la categoría'),
  descripcion: z.string().trim().min(3, 'Describe el gasto (mínimo 3 caracteres)').max(200, 'Máximo 200 caracteres'),
  monto: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Monto no válido (ej: 25.50)')
    .refine((v) => Number(v) > 0, 'El monto debe ser mayor a 0'),
  metodo: z.enum(['efectivo', 'qr'], { error: 'Elige cómo se pagó' }),
  comprobante: z.string().trim().max(40, 'Máximo 40 caracteres'),
});
type Formulario = z.infer<typeof schema>;

const AYUDA: Record<MetodoGasto, string> = {
  efectivo: 'Sale del efectivo de tu caja: se descuenta de lo que debe haber al cerrarla.',
  qr: 'Pagado por QR: no toca el efectivo de la caja.',
};

// Registrar un gasto (luz, bolsas, pasajes...). En efectivo sale de la caja abierta.
export function NuevoGastoModal({ onCerrar }: { onCerrar: () => void }) {
  const categorias = useCategoriasGasto();
  const turno = useTurnoActual();
  const registrar = useRegistrarGasto();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Formulario>({
    resolver: zodResolver(schema),
    defaultValues: { categoriaId: 0, descripcion: '', monto: '', metodo: 'efectivo', comprobante: '' },
  });
  const metodo = useWatch({ control, name: 'metodo' });
  const caja = turno.data;

  const enviar = handleSubmit(async (datos) => {
    try {
      await registrar.mutateAsync(datos);
      notificar.exito(datos.metodo === 'efectivo' ? `Gasto registrado: Bs ${datos.monto} salieron de la caja` : 'Gasto registrado');
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      icono="credit-card"
      titulo="Nuevo gasto"
      ocupado={registrar.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={registrar.isPending} onCancelar={onCerrar} textoGuardar="Registrar gasto" />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <div className="row">
          <div className="col-sm-6">
            <Campo id="gasto-categoria" etiqueta="Categoría" error={errors.categoriaId?.message}>
              <Controller
                control={control}
                name="categoriaId"
                render={({ field }) => (
                  <SelectBuscador
                    id="gasto-categoria"
                    valor={field.value || null}
                    onCambiar={(id) => field.onChange(id ?? 0)}
                    opciones={categorias.data?.map((c) => ({ id: c.id, texto: c.nombre }))}
                    cargando={categorias.isLoading}
                    placeholder="Elige la categoría"
                    invalido={!!errors.categoriaId}
                  />
                )}
              />
            </Campo>
          </div>
          <div className="col-sm-6">
            <Campo id="gasto-monto" etiqueta="Monto" error={errors.monto?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <InputMonto id="gasto-monto" className="form-control text-right" placeholder="0.00" autoFocus {...register('monto')} />
              </div>
            </Campo>
          </div>
        </div>
        <Campo id="gasto-descripcion" etiqueta="Descripción" error={errors.descripcion?.message}>
          <input id="gasto-descripcion" className="form-control" maxLength={200} placeholder="Ej: Factura de luz de noviembre" {...register('descripcion')} />
        </Campo>
        <div className="form-group form-group-sm">
          <label>¿Cómo se pagó?</label>
          <div className="metodos-gasto" role="radiogroup">
            {(Object.keys(NOMBRE_METODO) as MetodoGasto[]).map((m) => (
              <label key={m} className={`metodo-gasto${metodo === m ? ' activo' : ''}`}>
                <input type="radio" value={m} {...register('metodo')} />
                <i className={`ace-icon fa fa-${m === 'efectivo' ? 'money' : 'qrcode'}`} aria-hidden="true" /> {NOMBRE_METODO[m]}
              </label>
            ))}
          </div>
          <p className={`nota-stock${metodo === 'efectivo' && !caja ? ' text-danger' : ''}`}>
            {metodo === 'efectivo' && !turno.isLoading && !caja
              ? 'No tienes una caja abierta: abre tu caja en "Nueva venta" o elige otro medio de pago.'
              : AYUDA[metodo]}
            {metodo === 'efectivo' && caja && (
              <>
                {' '}
                Ahora hay <strong>Bs {caja.esperado}</strong> en tu caja.
              </>
            )}
          </p>
        </div>
        <Campo id="gasto-comprobante" etiqueta="N° de factura o recibo (opcional)" error={errors.comprobante?.message}>
          <input id="gasto-comprobante" className="form-control" maxLength={40} placeholder="Ej: 001234" {...register('comprobante')} />
        </Campo>
      </form>
    </Modal>
  );
}
