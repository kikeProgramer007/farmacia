import type { Paginado, ParametrosListado } from '@/shared/api/types';

// Pagina y filtra en el navegador listas cortas que el backend entrega completas (catálogos).
export function paginarLocal<T>(
  items: T[] | undefined,
  { q, pagina, porPagina }: ParametrosListado,
  textoBuscable: (item: T) => string,
): Paginado<T> | undefined {
  if (!items) return undefined;
  const termino = normalizar(q);
  const filtrados = termino ? items.filter((i) => normalizar(textoBuscable(i)).includes(termino)) : items;
  const paginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const actual = Math.min(pagina, paginas);
  return {
    datos: filtrados.slice((actual - 1) * porPagina, actual * porPagina),
    total: filtrados.length,
    pagina: actual,
    porPagina,
    paginas,
  };
}

// Ignora mayúsculas y acentos: "analgesicos" encuentra "Analgésicos".
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
