import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { mensajeDeError } from '@/shared/lib/errores';
import { useAuth } from './AuthContext';
import { useMarca } from '@/features/configuracion/hooks';

const loginSchema = z.object({
  usuario: z.string().trim().min(1, 'Ingresa tu usuario'),
  clave: z.string().min(1, 'Ingresa tu contraseña'),
});
type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { usuario, iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const { data: marca } = useMarca();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { usuario: '', clave: '' } });

  const destino = (ubicacion.state as { desde?: string } | null)?.desde ?? '/';
  if (usuario) return <Navigate to={destino} replace />;

  const enviar = handleSubmit(async ({ usuario: nombre, clave }) => {
    setErrorGeneral(null);
    try {
      await iniciarSesion(nombre, clave);
      navegar(destino, { replace: true });
    } catch (error) {
      setErrorGeneral(mensajeDeError(error));
    }
  });

  return (
    <div className="login-page">
      <main className="login-layout">
        <section className="login-story" aria-label="Sistema de Farmacia">
          <div className="login-brand">
            <i className="fa fa-plus-square" aria-hidden="true" /> {marca?.nombre ?? 'Sistema de Farmacia'}
          </div>
          <div>
            <h1>El cuidado empieza con una buena gestión.</h1>
            <p>Productos, clientes y ventas en un solo lugar. Todo listo para tu jornada.</p>
          </div>
          <small>Gestión y control farmacéutico</small>
        </section>

        <section className="login-form-area" aria-labelledby="login-title">
          <div className="login-box">
            <img className={`login-logo${marca?.logo ? ' login-logo-empresa' : ''}`} src={marca?.logo ?? '/pharmacy-mark.svg'} alt={marca?.nombre ?? 'Farmacia'} />
            <span className="page-eyebrow">BIENVENIDO/A</span>
            <h2 id="login-title">Iniciar sesión</h2>
            <p>Ingresa tus datos para acceder al sistema.</p>

            {errorGeneral && (
              <div className="alert alert-danger" role="alert">
                {errorGeneral}
              </div>
            )}

            <form onSubmit={enviar} noValidate>
              <div className={`form-group${errors.usuario ? ' has-error' : ''}`}>
                <label htmlFor="usuario">Usuario</label>
                <input
                  id="usuario"
                  className="form-control"
                  placeholder="Ingresa tu usuario"
                  autoComplete="username"
                  autoFocus
                  {...register('usuario')}
                />
                {errors.usuario && <span className="help-block">{errors.usuario.message}</span>}
              </div>
              <div className={`form-group${errors.clave ? ' has-error' : ''}`}>
                <label htmlFor="clave">Contraseña</label>
                <input
                  id="clave"
                  type="password"
                  className="form-control"
                  placeholder="Ingresa tu contraseña"
                  autoComplete="current-password"
                  {...register('clave')}
                />
                {errors.clave && <span className="help-block">{errors.clave.message}</span>}
              </div>
              <button className="btn btn-primary btn-block" type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <i className="fa fa-spinner fa-spin" aria-hidden="true" /> Ingresando…
                  </>
                ) : (
                  <>
                    Ingresar <i className="fa fa-arrow-right" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
            <div className="login-caption">
              <i className="fa fa-heartbeat" aria-hidden="true" /> Tu farmacia, organizada.
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
