import type { ReactNode } from 'react';
import { CargandoWidget } from './Cargando';

// Tarjeta con encabezado (widget-box de Ace) y botones opcionales a la derecha.
interface Props {
  titulo: ReactNode;
  icono: string;
  children: ReactNode;
  acciones?: ReactNode;
  /** Sin relleno interno (útil para tablas o listas que llegan al borde). */
  sinRelleno?: boolean;
  /** Muestra una capa de carga sobre el contenido mientras se actualizan sus datos. */
  cargando?: boolean;
}

export function Widget({ titulo, icono, children, acciones, sinRelleno, cargando }: Props) {
  return (
    <section className="widget-box no-margin-top position-relative">
      <div className="widget-header widget-header-small">
        <h5 className="widget-title">
          <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> {titulo}
        </h5>
        {acciones && <div className="widget-toolbar no-border">{acciones}</div>}
      </div>
      <div className="widget-body">
        <div className={sinRelleno ? 'widget-main no-padding' : 'widget-main padding-8'}>{children}</div>
      </div>
      {cargando && <CargandoWidget />}
    </section>
  );
}
