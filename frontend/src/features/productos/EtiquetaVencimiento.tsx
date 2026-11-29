import { formatearFecha, formatearFechaCorta } from './fechas';
import type { EstadoLote } from './types';

const ESTILO = {
  vencido: { clase: 'label-danger', titulo: 'Vencido' },
  por_vencer: { clase: 'label-danger', titulo: 'Por vencer' },
  ok: { clase: 'label-success', titulo: 'Vigente' },
} as const;

// Fecha de vencimiento con color: rojo si está vencido o por vencer, verde si está vigente.
export function EtiquetaVencimiento({ fecha, estado }: { fecha: string | null; estado: EstadoLote | null }) {
  if (!fecha) return <span className="text-muted" title="No controla vencimiento">No vence</span>;
  const { clase, titulo } = ESTILO[estado ?? 'ok'];
  return (
    <span className={`label label-sm ${clase}`} title={`${titulo}: ${formatearFecha(fecha)}`}>
      <span className="hidden-xs">{formatearFecha(fecha)}</span>
      <span className="visible-xs-inline">{formatearFechaCorta(fecha)}</span>
    </span>
  );
}
