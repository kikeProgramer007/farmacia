import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '@/features/auth/AuthContext';
import { tokenStorage } from '@/shared/api/tokenStorage';
import { notificar } from '@/shared/lib/notificar';
import type { EventosServidor } from './eventos';
import { TiempoRealContext, type EstadoConexion } from './TiempoRealContext';

// Conexión en tiempo real con el backend.
// Cuando otra caja vende o alguien edita productos, se refrescan los datos en pantalla
// (React Query vuelve a pedir solo lo que está a la vista).
export function TiempoRealProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  // 'conectando' mientras se abre el socket; luego lo actualizan los eventos del propio socket.
  const [estado, setEstado] = useState<EstadoConexion>('conectando');
  const usuarioId = usuario?.id;

  useEffect(() => {
    if (!usuarioId) return;
    const socket: Socket<EventosServidor> = io({
      auth: (cb) => cb({ token: tokenStorage.leer() }), // se lee en cada reconexión
      transports: ['websocket'],
      reconnectionDelayMax: 5000,
    });

    socket.on('connect', () => setEstado('conectado'));
    socket.on('disconnect', () => setEstado('desconectado'));
    socket.on('connect_error', () => setEstado('desconectado'));

    socket.on('productos:actualizados', () => {
      void queryClient.invalidateQueries({ queryKey: ['productos'] });
      void queryClient.invalidateQueries({ queryKey: ['ventas', 'buscar'] });
    });

    socket.on('venta:registrada', (venta) => {
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
      // Aviso solo si la venta la hizo otra persona.
      if (venta.usuario.id !== usuarioId) {
        notificar.info(`${venta.usuario.nombre} registró una venta de Bs ${venta.total}`);
      }
    });

    socket.on('venta:anulada', (venta) => {
      void queryClient.invalidateQueries({ queryKey: ['ventas'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
      if (venta.usuario.id !== usuarioId) {
        notificar.info(`${venta.usuario.nombre} anuló la venta N° ${String(venta.id).padStart(6, '0')} (Bs ${venta.total})`);
      }
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [usuarioId, queryClient]);

  return <TiempoRealContext.Provider value={usuarioId ? estado : 'desconectado'}>{children}</TiempoRealContext.Provider>;
}
