import { diaLargo, NOMBRES_PERIODO } from './periodos';
import type { usePeriodo } from './usePeriodo';

type EstadoPeriodo = ReturnType<typeof usePeriodo>;

export function SelectorPeriodo({ estado, cargando, children }: { estado: EstadoPeriodo; cargando?: boolean; children?: React.ReactNode }) {
  const { periodo, setPeriodo, rango, setRango, desde, hasta } = estado;
  return (
    <div className="filtros-reporte">
      <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Período">
        {(['7dias', '30dias', 'mes', 'rango'] as const).map((p) => (
          <button key={p} type="button" className={`btn ${periodo === p ? 'btn-primary' : 'btn-default'}`} aria-pressed={periodo === p}
            onClick={() => { if (p === 'rango') setRango({ desde, hasta }); setPeriodo(p); }}>
            {NOMBRES_PERIODO[p]}
          </button>
        ))}
      </div>
      {periodo === 'rango' && (
        <div className="filtro-rango">
          <label>Desde <input type="date" className="form-control input-sm" value={rango.desde} max={rango.hasta} onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))} /></label>
          <label>Hasta <input type="date" className="form-control input-sm" value={rango.hasta} min={rango.desde} onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))} /></label>
        </div>
      )}
      <span className="periodo-texto">
        {`${diaLargo(desde)} — ${diaLargo(hasta)}`}
        {cargando && <i className="fa fa-spinner fa-spin" aria-hidden="true" />}
      </span>
      {children}
    </div>
  );
}
