// Mensajes al usuario con SweetAlert2 (mismo estilo que el sistema anterior).
import Swal from 'sweetalert2';

const toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
  customClass: { popup: 'pharmacy-notification' },
});

export const notificar = {
  exito(mensaje: string) {
    void toast.fire({ icon: 'success', title: mensaje });
  },
  info(mensaje: string) {
    void toast.fire({ icon: 'info', title: mensaje, timer: 4000 });
  },
  error(mensaje: string) {
    void toast.fire({ icon: 'error', title: mensaje, timer: 5000 });
  },
  async confirmar(titulo: string, texto: string, textoBoton = 'Sí, continuar'): Promise<boolean> {
    const resultado = await Swal.fire({
      title: titulo,
      text: texto,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: textoBoton,
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      focusCancel: true,
    });
    return resultado.isConfirmed;
  },
};

/** Aviso que el usuario debe leer y cerrar (ej: no se puede eliminar porque está en uso). */
export async function avisar(titulo: string, texto: string) {
  await Swal.fire({ title: titulo, text: texto, icon: 'info', confirmButtonText: 'Entendido' });
}
