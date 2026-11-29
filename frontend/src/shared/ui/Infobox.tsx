// Indicador "infobox" de Ace. Si recibe onClick funciona como filtro (resaltado cuando está activo).
export type ColorInfobox = 'blue' | 'blue2' | 'green' | 'orange' | 'red' | 'pink' | 'purple' | 'grey' | 'brown';

interface Props {
  icono: string;
  valor: number | string | undefined;
  titulo: string;
  color: ColorInfobox;
  detalle?: string;
  activo?: boolean;
  onClick?: () => void;
}

export function Infobox({ icono, valor, titulo, color, detalle, activo, onClick }: Props) {
  const contenido = (
    <>
      <div className="infobox-icon">
        <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" />
      </div>
      <div className="infobox-data">
        <span className="infobox-data-number">
          {valor ?? <i className="fa fa-spinner fa-spin cargando-valor" aria-label="Cargando" />}
        </span>
        <div className="infobox-content">{titulo}</div>
      </div>
      {detalle && <div className="stat stat-important infobox-detalle">{detalle}</div>}
    </>
  );

  const clases = `infobox infobox-${color}${activo ? ' infobox-activo' : ''}`;
  if (!onClick) return <div className={clases}>{contenido}</div>;
  return (
    <button type="button" className={`${clases} infobox-boton`} aria-pressed={!!activo} onClick={onClick}>
      {contenido}
    </button>
  );
}
