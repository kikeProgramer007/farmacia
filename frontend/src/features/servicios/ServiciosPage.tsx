import { z } from 'zod';
import { http } from '@/shared/api/http';
import { CatalogoPage, type ConfigCatalogo } from '@/features/catalogos/CatalogoPage';
import type { ApiCatalogo } from '@/features/catalogos/api';
import { serviciosKeys, type Servicio, type ServicioPayload } from './api';

const serviciosApi: ApiCatalogo<Servicio, ServicioPayload> = {
  listar: () => http<Servicio[]>('/servicios'),
  crear: (datos) => http<Servicio>('/servicios', { method: 'POST', body: datos }),
  editar: (id, datos) => http<Servicio>(`/servicios/${id}`, { method: 'PATCH', body: datos }),
  desactivar: (id) => http<{ ok: boolean }>(`/servicios/${id}`, { method: 'DELETE' }),
};

// Servicios que se cobran en caja (consulta, inyectable, curación...). El precio es sugerido:
// en la venta se puede cambiar. Precio 0 = se escribe al cobrar.
const config: ConfigCatalogo<Servicio, ServicioPayload> = {
  singular: 'servicio',
  plural: 'Servicios',
  icono: 'stethoscope',
  permiso: 'servicios',
  queryKey: serviciosKeys.todos,
  api: serviciosApi,
  schema: z.object({
    nombre: z.string().trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
    precio: z.string().trim().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Precio no válido (0 si se define al cobrar)'),
  }),
  vacio: { nombre: '', precio: '' },
  aFormulario: (s) => ({ nombre: s.nombre, precio: s.precio }),
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', placeholder: 'Ej: Nebulización', maxLength: 100 },
    { nombre: 'precio', etiqueta: 'Precio sugerido (0 = se define al cobrar)', placeholder: '0.00', maxLength: 11, prefijo: 'Bs', inputMode: 'decimal' },
  ],
  columnas: [
    { titulo: 'Servicio', celda: (s) => s.nombre },
    {
      titulo: 'Precio sugerido (Bs)',
      className: 'text-right',
      celda: (s) => (s.precioCentavos > 0 ? s.precio : <span className="text-muted">Al cobrar</span>),
    },
  ],
  textoBuscable: (s) => s.nombre,
  conteoProductos: false,
  exportar: 'servicios',
};

export function ServiciosPage() {
  return <CatalogoPage config={config} />;
}
