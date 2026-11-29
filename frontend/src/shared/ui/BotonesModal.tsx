// Botones estándar del pie de un modal con formulario: Cancelar + Guardar.
interface Props {
  formId: string;
  guardando: boolean;
  onCancelar: () => void;
  textoGuardar?: string;
}

export function BotonesModal({ formId, guardando, onCancelar, textoGuardar = 'Guardar' }: Props) {
  return (
    <>
      <button type="button" className="btn btn-sm btn-default" onClick={onCancelar} disabled={guardando}>
        Cancelar
      </button>
      <button type="submit" form={formId} className="btn btn-sm btn-primary" disabled={guardando}>
        <i className={`ace-icon fa ${guardando ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" /> {textoGuardar}
      </button>
    </>
  );
}
