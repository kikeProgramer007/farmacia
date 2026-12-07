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
import { NOMBRE_METODO, useCategoriasIngreso, useRegistrarIngreso, type MetodoIngreso } from './api';

const FORM_ID = 'form-nuevo-ingreso';
const CAMPOS = ['categoriaId', 'descripcion', 'monto', 'metodo', 'comprobante'] as const;

const schema = z.object({
  categoriaId: z.number({ error: 'Elige la categoría' }).int().min(1, 'Elige la categoría'),
  descripcion: z.string().trim().min(3, 'Describe el ingreso (mínimo 3 caracteres)').max(200, 'Máximo 200 caracteres'),
  monto: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Monto no válido (ej: 25.50)')
    .refine((v) => Number(v) > 0, 'El monto debe ser mayor a 0'),
  metodo: z.enum(['efectivo', 'qr'], { error: 'Elige cómo se recibió' }),
  comprobante: z.string().trim().max(40, 'Máximo 40 caracteres'),
});
type Formulario = z.infer<typeof schema>;

const AYUDA: Record<MetodoIngreso, string> = {
  efectivo: 'Entra al efectivo de tu caja: se suma a lo que debe haber al cerrarla.',
  qr: 'Recibido por QR: no toca el efectivo de la caja.',
};

// Registrar otro ingreso (reposición de cambio, aporte, cobro de deuda...). En efectivo entra a la caja abierta.
export function NuevoIngresoModal({ onCerrar }: { onCerrar: () => void }) {
  const categorias = useCategoriasIngreso();
  const turno = useTurnoActual();
  const registrar = useRegistrarIngreso();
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
      notificar.exito(datos.metodo === 'efectivo' ? `Ingreso registrado: Bs ${datos.monto} entraron a la caja` : 'Ingreso registrado');
      onCerrar();
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS) ? 'Revisa los campos marcados' : error);
    }
  });

  return (
    <Modal
      abierto
      icono="plus-circle"
      titulo="Nuevo ingreso"
      ocupado={registrar.isPending}
      onCerrar={onCerrar}
      pie={<BotonesModal formId={FORM_ID} guardando={registrar.isPending} onCancelar={onCerrar} textoGuardar="Registrar ingreso" />}
    >
      <form id={FORM_ID} onSubmit={enviar} noValidate>
        <div className="row">
          <div className="col-sm-6">
            <Campo id="ingreso-categoria" etiqueta="Categoría" error={errors.categoriaId?.message}>
              <Controller
                control={control}
                name="categoriaId"
                render={({ field }) => (
                  <SelectBuscador
                    id="ingreso-categoria"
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
            <Campo id="ingreso-monto" etiqueta="Monto" error={errors.monto?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <InputMonto id="ingreso-monto" className="form-control text-right" placeholder="0.00" autoFocus {...register('monto')} />
              </div>
            </Campo>
          </div>
        </div>
        <Campo id="ingreso-descripcion" etiqueta="Descripción" error={errors.descripcion?.message}>
          <input id="ingreso-descripcion" className="form-control" maxLength={200} placeholder="Ej: Cambio en monedas traído del banco" {...register('descripcion')} />
        </Campo>
        <div className="form-group form-group-sm">
          <label>¿Cómo se recibió?</label>
          <div className="metodos-gasto" role="radiogroup">
            {(Object.keys(NOMBRE_METODO) as MetodoIngreso[]).map((m) => (
              <label key={m} className={`metodo-gasto${metodo === m ? ' activo' : ''}`}>
                <input type="radio" value={m} {...register('metodo')} />
                <i className={`ace-icon fa fa-${m === 'efectivo' ? 'money' : 'qrcode'}`} aria-hidden="true" /> {NOMBRE_METODO[m]}
              </label>
            ))}
          </div>
          <p className={`nota-stock${metodo === 'efectivo' && !caja ? ' text-danger' : ''}`}>
            {metodo === 'efectivo' && !turno.isLoading && !caja
              ? 'No tienes una caja abierta: abre tu caja en "Nueva venta" o en "Arqueo de caja", o elige otro medio.'
              : AYUDA[metodo]}
            {metodo === 'efectivo' && caja && (
              <>
                {' '}
                Ahora hay <strong>Bs {caja.esperado}</strong> en tu caja.
              </>
            )}
          </p>
        </div>
        <Campo id="ingreso-comprobante" etiqueta="N° de recibo o comprobante (opcional)" error={errors.comprobante?.message}>
          <input id="ingreso-comprobante" className="form-control" maxLength={40} placeholder="Ej: 001234" {...register('comprobante')} />
        </Campo>
      </form>
    </Modal>
  );
}
