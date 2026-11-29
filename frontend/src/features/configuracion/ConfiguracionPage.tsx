import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/ui/Campo';
import { Widget } from '@/shared/ui/Widget';
import { notificar } from '@/shared/lib/notificar';
import { aplicarErroresDelServidor, mensajeDeError } from '@/shared/lib/errores';
import { useConfiguracion, useGuardarConfiguracion } from './hooks';
import type { Configuracion } from './api';
import { RespaldosWidget } from './RespaldosWidget';

const schema = z.object({
  nombre: z.string().trim().min(1, 'Ingresa el nombre de la farmacia').max(100, 'Máximo 100 caracteres'),
  telefono: z.string().trim().max(30, 'Máximo 30 caracteres').regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )'),
  email: z.union([z.literal(''), z.email('Correo no válido')]),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres'),
  diasPorVencer: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Ingresa un número de días')
    .refine((v) => Number(v) >= 1 && Number(v) <= 365, 'Entre 1 y 365 días'),
});
type Formulario = z.infer<typeof schema>;
const CAMPOS = ['nombre', 'telefono', 'email', 'direccion', 'diasPorVencer'] as const;

const aFormulario = (c: Configuracion): Formulario => ({ ...c, diasPorVencer: String(c.diasPorVencer) });

// Datos de la farmacia: se muestran en la barra superior y en el encabezado del ticket.
export function ConfiguracionPage() {
  const consulta = useConfiguracion();
  const guardar = useGuardarConfiguracion();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isDirty },
  } = useForm<Formulario>({ resolver: zodResolver(schema), defaultValues: { nombre: '', telefono: '', email: '', direccion: '', diasPorVencer: '60' } });
  const vista = useWatch({ control });

  useEffect(() => {
    if (consulta.data) reset(aFormulario(consulta.data));
  }, [consulta.data, reset]);

  const enviar = handleSubmit(async (datos) => {
    try {
      reset(aFormulario(await guardar.mutateAsync({ ...datos, diasPorVencer: Number(datos.diasPorVencer) })));
      notificar.exito('Datos de la farmacia guardados');
    } catch (error) {
      notificar.error(aplicarErroresDelServidor(error, setError, CAMPOS));
    }
  });

  if (consulta.isError) return <div className="alert alert-danger">{mensajeDeError(consulta.error)}</div>;

  return (
    <div className="row">
      <div className="col-md-7">
        <Widget titulo="Datos de la farmacia" icono="building-o">
          <form className="padding-form" onSubmit={enviar} noValidate>
            <Campo id="cfg-nombre" etiqueta="Nombre de la farmacia" error={errors.nombre?.message}>
              <input id="cfg-nombre" className="form-control" placeholder="Ej: Farmacia Santa Rosa" disabled={consulta.isLoading} {...register('nombre')} />
            </Campo>
            <Campo id="cfg-direccion" etiqueta="Dirección" error={errors.direccion?.message}>
              <input id="cfg-direccion" className="form-control" placeholder="Ej: Av. 6 de Agosto 1234, La Paz" disabled={consulta.isLoading} {...register('direccion')} />
            </Campo>
            <div className="row">
              <div className="col-sm-6">
                <Campo id="cfg-telefono" etiqueta="Teléfono" error={errors.telefono?.message}>
                  <input id="cfg-telefono" className="form-control" inputMode="tel" placeholder="Ej: (2) 2412345" disabled={consulta.isLoading} {...register('telefono')} />
                </Campo>
              </div>
              <div className="col-sm-6">
                <Campo id="cfg-email" etiqueta="Correo" error={errors.email?.message}>
                  <input id="cfg-email" type="email" className="form-control" placeholder="Ej: contacto@farmacia.bo" disabled={consulta.isLoading} {...register('email')} />
                </Campo>
              </div>
            </div>
            <h4 className="header smaller lighter blue">
              <i className="ace-icon fa fa-clock-o" aria-hidden="true" /> Alertas de inventario
            </h4>
            <div className="row">
              <div className="col-sm-6">
                <Campo id="cfg-dias" etiqueta="Avisar vencimientos con anticipación de" error={errors.diasPorVencer?.message}>
                  <div className="input-group">
                    <input id="cfg-dias" type="number" min={1} max={365} className="form-control" disabled={consulta.isLoading} {...register('diasPorVencer')} />
                    <span className="input-group-addon">días</span>
                  </div>
                </Campo>
              </div>
              <div className="col-sm-6">
                <p className="nota-stock">Los lotes que vencen dentro de este plazo se marcan en rojo en la caja, en productos y en el inicio.</p>
              </div>
            </div>
            <div className="form-actions-bar">
              <button type="submit" className="btn btn-sm btn-primary" disabled={guardar.isPending || !isDirty}>
                <i className={`ace-icon fa ${guardar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> Guardar cambios
              </button>
              {isDirty && (
                <button type="button" className="btn btn-sm btn-default" onClick={() => consulta.data && reset(aFormulario(consulta.data))}>
                  Descartar
                </button>
              )}
            </div>
          </form>
        </Widget>
      </div>
      <div className="col-md-5">
        <Widget titulo="Así se verá en el ticket" icono="file-text-o">
          <div className="vista-ticket" aria-label="Vista previa del encabezado del ticket">
            <strong className="vista-ticket-nombre">{vista.nombre || 'Nombre de la farmacia'}</strong>
            {vista.direccion && <span>{vista.direccion}</span>}
            {vista.telefono && <span>Tel.: {vista.telefono}</span>}
            <hr />
            <strong>TICKET N° 000123</strong>
            <small className="text-muted">Fecha, cliente, productos y total…</small>
          </div>
        </Widget>
        <RespaldosWidget />
      </div>
    </div>
  );
}
