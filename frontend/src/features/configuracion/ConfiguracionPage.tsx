import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Campo } from '@/shared/ui/Campo';
import { Widget } from '@/shared/ui/Widget';
import { notificar } from '@/shared/lib/notificar';
import { marcarErroresDeCampos } from '@/shared/lib/errores';
import { useConfiguracion, useGuardarConfiguracion } from './hooks';
import type { Configuracion } from './api';
import { RespaldosWidget } from './RespaldosWidget';
import { SonidosWidget } from './sonidos/SonidosWidget';
import { AlertaError } from '@/shared/ui/AlertaError';
import { LogoEmpresa } from './LogoEmpresa';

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
  pieTicket: z.string().trim().max(200, 'Máximo 200 caracteres').refine((v) => v.split('\n').length <= 3, 'Máximo 3 líneas'),
  cajaDiaAnterior: z.enum(['avisar', 'bloquear']),
  horasAvisoCaja: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Ingresa un número de horas')
    .refine((v) => Number(v) >= 1 && Number(v) <= 72, 'Entre 1 y 72 horas'),
});
type Formulario = z.infer<typeof schema>;
const CAMPOS = ['nombre', 'telefono', 'email', 'direccion', 'diasPorVencer', 'pieTicket', 'cajaDiaAnterior', 'horasAvisoCaja'] as const;

const aFormulario = ({ nombre, telefono, email, direccion, diasPorVencer, pieTicket, cajaDiaAnterior, horasAvisoCaja }: Configuracion): Formulario => ({
  nombre, telefono, email, direccion, pieTicket, diasPorVencer: String(diasPorVencer), cajaDiaAnterior, horasAvisoCaja: String(horasAvisoCaja),
});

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
  } = useForm<Formulario>({ resolver: zodResolver(schema), defaultValues: { nombre: '', telefono: '', email: '', direccion: '', diasPorVencer: '60', pieTicket: '', cajaDiaAnterior: 'avisar', horasAvisoCaja: '12' } });
  const vista = useWatch({ control });

  useEffect(() => {
    if (consulta.data) reset(aFormulario(consulta.data));
  }, [consulta.data, reset]);

  const enviar = handleSubmit(async (datos) => {
    try {
      reset(aFormulario(await guardar.mutateAsync({ ...datos, diasPorVencer: Number(datos.diasPorVencer), horasAvisoCaja: Number(datos.horasAvisoCaja) })));
      notificar.exito('Datos de la farmacia guardados');
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS) ? 'Revisa los campos marcados' : error);
    }
  });

  if (consulta.isError) return <AlertaError error={consulta.error} />;

  return (
    <>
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
              <i className="ace-icon fa fa-picture-o" aria-hidden="true" /> Logo de la empresa
            </h4>
            <LogoEmpresa logo={consulta.data?.logo ?? null} />
            <h4 className="header smaller lighter blue">
              <i className="ace-icon fa fa-file-text-o" aria-hidden="true" /> Ticket
            </h4>
            <Campo id="cfg-pie" etiqueta="Pie del ticket (mensaje al final)" error={errors.pieTicket?.message}>
              <textarea id="cfg-pie" className="form-control" rows={3} maxLength={200} placeholder="Ej: Gracias por su preferencia" disabled={consulta.isLoading} {...register('pieTicket')} />
            </Campo>
            <p className="nota-stock">Hasta 3 líneas. Déjalo vacío si no quieres mensaje al final del ticket.</p>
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
            <h4 className="header smaller lighter blue">
              <i className="ace-icon fa fa-lock" aria-hidden="true" /> Control de caja
            </h4>
            <div className="row">
              <div className="col-sm-6">
                <Campo id="cfg-caja-dia" etiqueta="Si la caja quedó abierta de un día anterior" error={errors.cajaDiaAnterior?.message}>
                  <select id="cfg-caja-dia" className="form-control" disabled={consulta.isLoading} {...register('cajaDiaAnterior')}>
                    <option value="avisar">Solo avisar al cajero</option>
                    <option value="bloquear">No dejar vender hasta cerrarla</option>
                  </select>
                </Campo>
              </div>
              <div className="col-sm-6">
                <Campo id="cfg-horas-caja" etiqueta="Avisar al administrador si una caja lleva abierta más de" error={errors.horasAvisoCaja?.message}>
                  <div className="input-group">
                    <input id="cfg-horas-caja" type="number" min={1} max={72} className="form-control" disabled={consulta.isLoading} {...register('horasAvisoCaja')} />
                    <span className="input-group-addon">horas</span>
                  </div>
                </Campo>
              </div>
            </div>
            <p className="nota-stock">
              Cada cajero debe cerrar su caja al terminar el día (contando el efectivo). Si la deja abierta, al día siguiente verá un aviso en todas las pantallas;
              con "No dejar vender", tendrá que cerrarla y abrir una nueva antes de vender o mover efectivo. El aviso al administrador llega a la campana y se repite cada 24 horas.
            </p>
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
          <div className="vista-ticket" aria-label="Vista previa del ticket">
            {consulta.data?.logo && <img className="vista-ticket-logo" src={consulta.data.logo} alt="" />}
            <strong className="vista-ticket-nombre">{vista.nombre || 'Nombre de la farmacia'}</strong>
            {vista.direccion && <span>{vista.direccion}</span>}
            {vista.telefono && <span>Tel.: {vista.telefono}</span>}
            <hr />
            <strong>TICKET N° 000123</strong>
            <small className="text-muted">Fecha, cliente, productos y total…</small>
            {vista.pieTicket?.trim() && (
              <>
                <hr />
                <span className="vista-ticket-pie">{vista.pieTicket.trim()}</span>
              </>
            )}
          </div>
        </Widget>
        <RespaldosWidget />
      </div>
    </div>
    <div className="row">
      <div className="col-xs-12">
        <SonidosWidget />
      </div>
    </div>
    </>
  );
}
