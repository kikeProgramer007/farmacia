import type { ReactNode } from 'react';

// Íconos de acción por fila, al estilo "action-buttons" de Ace.
interface Props {
  nombre: string;
  onEditar?: () => void;
  onEliminar?: () => void;
  deshabilitado?: boolean;
  /** Acciones adicionales (usar <BotonIcono />). */
  children?: ReactNode;
}

export function BotonesFila({ nombre, onEditar, onEliminar, deshabilitado, children }: Props) {
  return (
    <div className="action-buttons">
      {onEditar && <BotonIcono icono="pencil" titulo={`Editar ${nombre}`} color="blue" onClick={onEditar} deshabilitado={deshabilitado} />}
      {children}
      {onEliminar && <BotonIcono icono="trash-o" titulo={`Eliminar ${nombre}`} color="red" onClick={onEliminar} deshabilitado={deshabilitado} />}
    </div>
  );
}

interface PropsIcono {
  icono: string;
  titulo: string;
  color?: 'blue' | 'red' | 'orange';
  onClick: () => void;
  deshabilitado?: boolean;
}

export function BotonIcono({ icono, titulo, color = 'blue', onClick, deshabilitado }: PropsIcono) {
  // El title corto ("Editar") sirve de tooltip; aria-label incluye el registro para lectores de pantalla.
  const corto = titulo.split(' ')[0];
  return (
    <button type="button" className={`btn-icono ${color}`} title={corto} aria-label={titulo} onClick={onClick} disabled={deshabilitado}>
      <i className={`ace-icon fa fa-${icono} bigger-130`} aria-hidden="true" />
    </button>
  );
}
