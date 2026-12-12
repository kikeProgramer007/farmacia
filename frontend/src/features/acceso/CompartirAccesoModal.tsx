import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/shared/ui/Modal';
import { Campo } from '@/shared/ui/Campo';
import { AlertaError } from '@/shared/ui/AlertaError';
import { CargandoPagina } from '@/shared/ui/Cargando';
import { copiarTexto } from '@/shared/lib/copiar';
import { notificar } from '@/shared/lib/notificar';
import { accesoApi } from './api';
import { armarMensaje, enlaceWhatsApp, normalizarNumero, ultimoNumero } from './mensaje';

// "Compartir acceso" (menú del usuario, permiso "configuracion"):
// dirección actual del sistema para entrar desde otras PCs de la red, para copiar o enviar por WhatsApp.
export function CompartirAccesoModal({ onCerrar }: { onCerrar: () => void }) {
  // Siempre se pide de nuevo: la IP de la PC puede haber cambiado.
  const consulta = useQuery({ queryKey: ['acceso', 'enlace'], queryFn: accesoApi.enlace, staleTime: 0, gcTime: 0 });
  const enlace = consulta.data;
  const [mensajeEditado, setMensajeEditado] = useState<string | null>(null);
  const [numero, setNumero] = useState(ultimoNumero.leer);

  const mensaje = mensajeEditado ?? (enlace ? armarMensaje(enlace) : '');
  const sinRed = enlace?.url.includes('localhost') ?? false;

  const copiar = async (texto: string, que: string) => {
    if (await copiarTexto(texto)) notificar.exito(`${que} copiado`);
    else notificar.error('No se pudo copiar. Selecciona el texto y cópialo con Ctrl+C.');
  };

  const enviarWhatsApp = () => {
    const destino = normalizarNumero(numero);
    if (destino && destino.length < 10) {
      notificar.error('Revisa el número: escribe el celular de 8 dígitos o déjalo vacío para elegir el contacto.');
      return;
    }
    ultimoNumero.guardar(numero.trim());
    window.open(enlaceWhatsApp(destino, mensaje), '_blank', 'noopener');
  };

  return (
    <Modal
      abierto
      tamano="md"
      icono="share-alt"
      titulo="Compartir acceso al sistema"
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar}>
            Cerrar
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={!enlace} onClick={() => void copiar(mensaje, 'Mensaje')}>
            <i className="ace-icon fa fa-copy" aria-hidden="true" /> Copiar mensaje
          </button>
          <button type="button" className="btn btn-sm btn-success" disabled={!enlace} onClick={enviarWhatsApp}>
            <i className="ace-icon fa fa-whatsapp" aria-hidden="true" /> Enviar por WhatsApp
          </button>
        </>
      }
    >
      {consulta.isLoading && <CargandoPagina texto="Buscando la dirección del sistema…" />}
      {consulta.isError && <AlertaError error={consulta.error} titulo="No se pudo obtener la dirección" onReintentar={() => void consulta.refetch()} compacta />}

      {enlace && (
        <>
          <p className="text-muted">
            Comparte esta dirección con quienes usan el sistema en otras PCs{enlace.publico ? '.' : ' conectadas a la misma red de la farmacia.'}
          </p>

          {sinRed && (
            <div className="alert alert-warning">
              <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Esta PC no está conectada a ninguna red: las otras PCs no podrán entrar.
            </div>
          )}

          <Campo id="acceso-url" etiqueta="Dirección del sistema">
            <div className="input-group input-group-sm">
              <input id="acceso-url" className="form-control" readOnly value={enlace.url} onFocus={(e) => e.target.select()} />
              <span className="input-group-btn">
                <button type="button" className="btn btn-sm btn-default" onClick={() => void copiar(enlace.url, 'Dirección')}>
                  <i className="ace-icon fa fa-copy" aria-hidden="true" /> Copiar
                </button>
              </span>
            </div>
          </Campo>

          {enlace.alternativas.length > 0 && (
            <details className="form-group form-group-sm">
              <summary className="text-muted">Otras direcciones de esta PC (si la anterior no funciona)</summary>
              <ul className="list-unstyled" style={{ marginTop: 6 }}>
                {enlace.alternativas.map((url) => (
                  <li key={url}>
                    <code>{url}</code>{' '}
                    <button type="button" className="btn btn-minier btn-white" onClick={() => void copiar(url, 'Dirección')}>
                      <i className="ace-icon fa fa-copy" aria-hidden="true" /> Copiar
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {!enlace.descarga && !enlace.publico && (
            <p className="small text-muted">
              <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> El instalador para colaboradores aún no está en este servidor: por ahora se comparte solo la dirección.
            </p>
          )}

          <Campo id="acceso-mensaje" etiqueta="Mensaje (puedes editarlo)">
            <textarea id="acceso-mensaje" className="form-control" rows={7} style={{ minHeight: 150, height: 'auto', resize: 'vertical' }} value={mensaje} onChange={(e) => setMensajeEditado(e.target.value)} />
          </Campo>

          <Campo id="acceso-numero" etiqueta="Número de WhatsApp">
            <input
              id="acceso-numero"
              className="form-control"
              inputMode="tel"
              placeholder="Ej: 71234567 (vacío = elegir el contacto en WhatsApp)"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && enviarWhatsApp()}
            />
          </Campo>
          <p className="small text-muted">
            Se abre WhatsApp con el mensaje listo; solo falta pulsar enviar. Necesita internet en esta PC.
          </p>
        </>
      )}
    </Modal>
  );
}
