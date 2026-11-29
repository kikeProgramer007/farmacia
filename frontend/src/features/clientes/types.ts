export interface Cliente {
  id: number;
  nombre: string;
  telefono: string;
  direccion: string;
  /** Ventas registradas a este cliente. */
  ventas: number;
  /** "Público general": se usa en ventas sin cliente y no se puede eliminar. */
  esGeneral: boolean;
}

export interface ClientePayload {
  nombre: string;
  telefono: string;
  direccion: string;
}
