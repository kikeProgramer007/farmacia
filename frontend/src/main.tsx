import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Plantilla Ace Admin 1.4 (Bootstrap 3) + estilos propios de la farmacia.
import './styles/ace/css/bootstrap.min.css';
import './styles/ace/font-awesome/css/font-awesome.min.css';
import './styles/ace/css/ace.min.css';
import './styles/ace/css/ace-skins.min.css';
import './styles/farmacia.css';
import './styles/app.css';
import './styles/tema-compacto.css';
import './styles/modo-oscuro.css';
import { App } from './app/App';
import { aplicarTema, temaGuardado } from './shared/lib/tema';

// El tema se aplica antes de dibujar, para que no "parpadee" en blanco al abrir.
aplicarTema(temaGuardado());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
