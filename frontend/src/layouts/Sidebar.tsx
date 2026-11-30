import { NavLink, useMatch } from 'react-router';
import { SECCIONES, type GrupoMenu, type SeccionMenu } from '@/config/navegacion';
import { useAuth } from '@/features/auth/AuthContext';

interface Props {
  minimizado: boolean;
  fijo: boolean;
  compacto: boolean;
  submenuHover: boolean;
  activoAlterno: boolean;
  abiertoMovil: boolean;
  onAlternarMinimizado: () => void;
  onNavegar: () => void;
}

export function Sidebar({ minimizado, fijo, compacto, submenuHover, activoAlterno, abiertoMovil, onAlternarMinimizado, onNavegar }: Props) {
  const { puede } = useAuth();
  const grupos = agrupar(SECCIONES.filter((s) => !s.oculta && puede(s.permiso)));

  const clases = ['sidebar', 'responsive', fijo && 'sidebar-fixed', compacto && 'compact', minimizado && 'menu-min', abiertoMovil && 'display']
    .filter(Boolean)
    .join(' ');

  // Clases de Ace por ítem: "hover" (Submenu on Hover) y "highlight" (Alt. Active Item).
  const extra = [submenuHover && 'hover', activoAlterno && 'highlight'].filter(Boolean).join(' ');

  return (
    <aside id="sidebar" className={clases} aria-label="Navegación principal">
      <ul className="nav nav-list">
        {grupos.map(([grupo, secciones]) => (
          <GrupoItems key={grupo} grupo={grupo} secciones={secciones} extra={extra} onNavegar={onNavegar} />
        ))}
      </ul>
      <div className="sidebar-toggle sidebar-collapse">
        <button
          type="button"
          className="sidebar-collapse-button"
          aria-label={minimizado ? 'Expandir menú lateral' : 'Contraer menú lateral'}
          aria-expanded={!minimizado}
          onClick={onAlternarMinimizado}
        >
          <i className={`ace-icon fa fa-angle-double-${minimizado ? 'right' : 'left'}`} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

function GrupoItems({ grupo, secciones, extra, onNavegar }: { grupo: GrupoMenu; secciones: SeccionMenu[]; extra: string; onNavegar: () => void }) {
  return (
    <>
      {grupo !== 'General' && (
        <li className="nav-grupo" aria-hidden="true">
          {grupo}
        </li>
      )}
      {secciones.map((s) => (
        <ItemMenu key={s.ruta} seccion={s} extra={extra} onNavegar={onNavegar} />
      ))}
    </>
  );
}

// Ace espera <li class="active"><a>…</a></li>, por eso el estado activo va en el <li>.
// Las secciones aún no migradas se muestran atenuadas.
function ItemMenu({ seccion, extra, onNavegar }: { seccion: SeccionMenu; extra: string; onNavegar: () => void }) {
  const activo = useMatch({ path: seccion.ruta, end: true }) !== null;
  const clases = [activo && 'active', !seccion.disponible && 'menu-pendiente', extra].filter(Boolean).join(' ');
  return (
    <li className={clases || undefined}>
      <NavLink
        to={seccion.ruta}
        end
        title={seccion.disponible ? seccion.titulo : `${seccion.titulo} (próximamente)`}
        onClick={onNavegar}
      >
        <i className={`menu-icon fa fa-${seccion.icono}`} aria-hidden="true" />
        <span className="menu-text">{seccion.titulo}</span>
      </NavLink>
    </li>
  );
}

// Agrupa conservando el orden en que aparecen en SECCIONES.
function agrupar(secciones: SeccionMenu[]): [GrupoMenu, SeccionMenu[]][] {
  const mapa = new Map<GrupoMenu, SeccionMenu[]>();
  for (const s of secciones) mapa.set(s.grupo, [...(mapa.get(s.grupo) ?? []), s]);
  return [...mapa.entries()];
}
