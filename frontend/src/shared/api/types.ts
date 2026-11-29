// Respuesta paginada estándar del backend.
export interface Paginado<T> {
  datos: T[];
  total: number;
  pagina: number;
  porPagina: number;
  paginas: number;
}

export interface ParametrosListado {
  q: string;
  pagina: number;
  porPagina: number;
}
