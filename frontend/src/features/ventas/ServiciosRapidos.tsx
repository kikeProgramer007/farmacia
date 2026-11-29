import { useServicios, type Servicio } from '@/features/servicios/api';

// Botones para agregar servicios (consulta, inyectable, curación...) a la venta.
export function ServiciosRapidos({ onAgregar }: { onAgregar: (s: Servicio) => void }) {
  const { data: servicios = [] } = useServicios();
  if (servicios.length === 0) return null;
  return (
    <div className="servicios-rapidos" aria-label="Agregar servicio">
      <span className="servicios-titulo"><i className="ace-icon fa fa-stethoscope" aria-hidden="true" /> Servicios:</span>
      {servicios.map((s) => (
        <button key={s.id} type="button" className="btn btn-minier btn-white btn-info" onClick={() => onAgregar(s)}
          title={s.precioCentavos > 0 ? `Bs ${s.precio}` : 'El precio se escribe al cobrar'}>
          {s.nombre}{s.precioCentavos > 0 && <small> · {s.precio}</small>}
        </button>
      ))}
    </div>
  );
}
