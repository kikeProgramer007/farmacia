import { useState } from 'react';
import type { ParametrosListado } from '@/shared/api/types';
import { useDebounce } from './useDebounce';

// Estado común de cualquier tabla: texto de búsqueda, página y cantidad por página.
// La búsqueda se aplica cuando el usuario deja de escribir y siempre vuelve a la página 1.
export function useListado(porPaginaInicial = 10) {
  const [busqueda, setBusquedaTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPaginaValor] = useState(porPaginaInicial);
  const q = useDebounce(busqueda.trim());

  const parametros: ParametrosListado = { q, pagina, porPagina };

  return {
    parametros,
    busqueda,
    setBusqueda: (texto: string) => {
      setBusquedaTexto(texto);
      setPagina(1);
    },
    setPagina,
    setPorPagina: (cantidad: number) => {
      setPorPaginaValor(cantidad);
      setPagina(1);
    },
    /** Para filtros propios de cada pantalla: vuelve a la página 1. */
    reiniciarPagina: () => setPagina(1),
  };
}
