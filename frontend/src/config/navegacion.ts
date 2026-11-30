// Menú lateral: una sola fuente para el sidebar, el título de cada página y sus permisos.
export type GrupoMenu = 'General' | 'Ventas' | 'Inventario' | 'Administración';

export interface SeccionMenu {
  ruta: string;
  titulo: string;
  descripcion: string;
  icono: string; // nombre de Font Awesome 4 (sin "fa-")
  grupo: GrupoMenu;
  permiso?: string; // sin permiso = visible para cualquier usuario con sesión
  disponible: boolean; // false = todavía no migrada al sistema nuevo
  /** true = tiene ruta y título, pero no aparece en el menú (ej: "Nueva compra"). */
  oculta?: boolean;
}


export const SECCIONES: SeccionMenu[] = [
  { ruta: '/', titulo: 'Inicio', descripcion: 'Resumen de tu farmacia', icono: 'tachometer', grupo: 'General', disponible: true },
  { ruta: '/notificaciones', titulo: 'Notificaciones', descripcion: 'Avisos del sistema y recordatorios', icono: 'bell', grupo: 'General', disponible: true, oculta: true },

  { ruta: '/ventas/nueva', titulo: 'Nueva venta', descripcion: 'Registra una venta', icono: 'shopping-cart', grupo: 'Ventas', permiso: 'nueva_venta', disponible: true },
  { ruta: '/ventas', titulo: 'Historial de ventas', descripcion: 'Ventas registradas', icono: 'history', grupo: 'Ventas', permiso: 'ventas', disponible: true },
  { ruta: '/caja/arqueo', titulo: 'Arqueo de caja', descripcion: 'Ventas, ganancia y efectivo del día', icono: 'calculator', grupo: 'Ventas', permiso: 'arqueo', disponible: true },
  { ruta: '/servicios', titulo: 'Servicios', descripcion: 'Consulta, inyectable, curación y otros', icono: 'stethoscope', grupo: 'Ventas', permiso: 'servicios', disponible: true },
  { ruta: '/clientes', titulo: 'Clientes', descripcion: 'Registro de clientes', icono: 'users', grupo: 'Ventas', permiso: 'clientes', disponible: true },
  { ruta: '/reportes', titulo: 'Reportes', descripcion: 'Ventas, productos e inventario', icono: 'bar-chart', grupo: 'Ventas', permiso: 'ventas', disponible: true },

  { ruta: '/productos', titulo: 'Productos', descripcion: 'Catálogo, existencias y vencimientos', icono: 'medkit', grupo: 'Inventario', permiso: 'productos', disponible: true },
  { ruta: '/compras', titulo: 'Compras', descripcion: 'Ingreso de mercadería por lotes', icono: 'truck', grupo: 'Inventario', permiso: 'compras', disponible: true },
  { ruta: '/proveedores', titulo: 'Proveedores', descripcion: 'Droguerías y distribuidoras', icono: 'building-o', grupo: 'Inventario', permiso: 'compras', disponible: true },
  { ruta: '/compras/nueva', titulo: 'Nueva compra', descripcion: 'Registra la mercadería que llegó', icono: 'truck', grupo: 'Inventario', permiso: 'compras', disponible: true, oculta: true },
  { ruta: '/tipos', titulo: 'Tipos', descripcion: 'Clasificación de productos', icono: 'tags', grupo: 'Inventario', permiso: 'tipos', disponible: true },
  { ruta: '/presentaciones', titulo: 'Presentaciones', descripcion: 'Formas de presentación', icono: 'cube', grupo: 'Inventario', permiso: 'presentacion', disponible: true },
  { ruta: '/laboratorios', titulo: 'Laboratorios', descripcion: 'Laboratorios proveedores', icono: 'flask', grupo: 'Inventario', permiso: 'laboratorios', disponible: true },

  { ruta: '/usuarios', titulo: 'Usuarios', descripcion: 'Usuarios y permisos', icono: 'user', grupo: 'Administración', permiso: 'usuarios', disponible: true },
  { ruta: '/configuracion', titulo: 'Configuración', descripcion: 'Datos de la farmacia', icono: 'cog', grupo: 'Administración', permiso: 'configuracion', disponible: true },
];

export function seccionPorRuta(ruta: string): SeccionMenu | undefined {
  return SECCIONES.find((s) => s.ruta === ruta);
}
