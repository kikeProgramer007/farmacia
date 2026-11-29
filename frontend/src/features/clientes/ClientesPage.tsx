import { useState } from 'react';
import { useListado } from '@/shared/hooks/useListado';
import { mensajeDeError } from '@/shared/lib/errores';
import { notificar } from '@/shared/lib/notificar';
import { iniciales } from '@/shared/lib/texto';
import { BotonesFila } from '@/shared/ui/BotonesFila';
import { TablaPaginada, type Columna } from '@/shared/ui/TablaPaginada';
import { Widget } from '@/shared/ui/Widget';
import { useClientes, useDesactivarCliente } from './hooks';
import { ClienteModal } from './ClienteModal';
import type { Cliente } from './types';

export function ClientesPage() {
  const listado = useListado(10);
  const consulta = useClientes(listado.parametros);
  const desactivar = useDesactivarCliente();
  // undefined = modal cerrado | null = nuevo | Cliente = editando
  const [enModal, setEnModal] = useState<Cliente | null | undefined>(undefined);

  const eliminar = async (c: Cliente) => {
    const texto = c.ventas > 0
      ? `"${c.nombre}" tiene ${c.ventas} venta(s). Sus ventas se conservan, pero ya no podrás elegirlo en ventas nuevas.`
      : `"${c.nombre}" ya no aparecerá en la lista de clientes.`;
    if (!(await notificar.confirmar('¿Eliminar cliente?', texto, 'Sí, eliminar'))) return;
    try {
      await desactivar.mutateAsync(c.id);
      notificar.exito('Cliente eliminado');
    } catch (error) {
      notificar.error(mensajeDeError(error));
    }
  };

  const columnas: Columna<Cliente>[] = [
    {
      titulo: 'Cliente',
      celda: (c) => (
        <div className="celda-persona">
          <span className="avatar-iniciales">{iniciales(c.nombre)}</span>
          <span>
            <strong className="producto-nombre">{c.nombre}</strong>
            {c.esGeneral && <small className="producto-sub">Se usa en ventas sin cliente</small>}
          </span>
        </div>
      ),
    },
    { titulo: 'Teléfono', celda: (c) => c.telefono || <span className="text-muted">—</span> },
    { titulo: 'Dirección', ocultarEnMovil: true, celda: (c) => c.direccion || <span className="text-muted">—</span> },
    { titulo: 'Ventas', ocultarEnMovil: true, className: 'text-center', celda: (c) => <span className={`badge ${c.ventas ? 'badge-info' : 'badge-grey'}`}>{c.ventas}</span> },
    {
      titulo: 'Acciones',
      className: 'col-acciones',
      celda: (c) => (
        <BotonesFila
          nombre={c.nombre}
          onEditar={() => setEnModal(c)}
          onEliminar={c.esGeneral ? undefined : () => eliminar(c)}
          deshabilitado={desactivar.isPending}
        />
      ),
    },
  ];

  return (
    <>
      <Widget
        titulo="Lista de clientes"
        icono="users"
        acciones={
          <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setEnModal(null)}>
            <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo cliente
          </button>
        }
      >
        <TablaPaginada
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? mensajeDeError(consulta.error) : null}
          claveFila={(c) => c.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
        />
      </Widget>
      {enModal !== undefined && <ClienteModal cliente={enModal} onCerrar={() => setEnModal(undefined)} />}
    </>
  );
}

