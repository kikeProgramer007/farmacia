import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { seccionPorRuta } from '@/config/navegacion';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

const CLAVE_MENU_MINIMIZADO = 'farmacia.menuMinimizado';

function leerMinimizado(): boolean {
  try {
    return localStorage.getItem(CLAVE_MENU_MINIMIZADO) === '1';
  } catch {
    return false;
  }
}

// Estructura del panel: barra superior + menú lateral + migas + título + contenido.
export function AdminLayout() {
  const { pathname } = useLocation();
  const seccion = seccionPorRuta(pathname);
  const [minimizado, setMinimizado] = useState(leerMinimizado);
  const [menuMovil, setMenuMovil] = useState(false);
  const [anio] = useState(() => new Date().getFullYear());

  const alternarMinimizado = () => {
    setMinimizado((v) => {
      try {
        localStorage.setItem(CLAVE_MENU_MINIMIZADO, v ? '0' : '1');
      } catch {
        /* sin almacenamiento */
      }
      return !v;
    });
  };

  return (
    <div className="skin-3 pharmacy-app tema-compacto">
      <a href="#main-content" className="skip-link">
        Ir al contenido principal
      </a>
      <Navbar onAlternarMenuMovil={() => setMenuMovil((v) => !v)} />
      <div className="main-container" id="main-container">
        <Sidebar
          minimizado={minimizado}
          abiertoMovil={menuMovil}
          onAlternarMinimizado={alternarMinimizado}
          onNavegar={() => setMenuMovil(false)}
        />
        {menuMovil && <div className="sidebar-fondo" aria-hidden="true" onClick={() => setMenuMovil(false)} />}
        <main className="main-content" id="main-content" tabIndex={-1}>
          <div className="main-content-inner">
            <div className="page-content">
              {seccion && (
                <div className="page-bar">
                  <div className="page-bar-titulo">
                    <h1>{seccion.titulo}</h1>
                    <span className="page-bar-desc">{seccion.descripcion}</span>
                  </div>
                  <ol className="breadcrumb page-bar-migas" aria-label="Ruta de navegación">
                    <li>
                      <Link to="/">
                        <i className="ace-icon fa fa-home" aria-hidden="true" /> Inicio
                      </Link>
                    </li>
                    {seccion.ruta !== '/' && (
                      <li className="active" aria-current="page">
                        {seccion.titulo}
                      </li>
                    )}
                  </ol>
                </div>
              )}
              <Outlet />
            </div>
            <footer className="pharmacy-footer">
              <span>
                <i className="fa fa-plus-square" aria-hidden="true" /> Sistema de Farmacia
              </span>
              <span>Gestión y control farmacéutico · {anio}</span>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
