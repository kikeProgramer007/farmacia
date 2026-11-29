import { useRef, useState } from 'react';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { notificar } from '@/shared/lib/notificar';
import { comprasApi } from './api';
import { useBuscarProductosCompra } from './hooks';
import type { ProductoCompra } from './types';

// Buscador del formulario de compra: por nombre o con el lector de código de barras (Enter).
export function BuscadorProductosCompra({ onAgregar }: { onAgregar: (p: ProductoCompra) => void }) {
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(texto.trim(), 200);
  const { data: resultados = [], isFetching } = useBuscarProductosCompra(q);

  const elegir = (p: ProductoCompra) => {
    onAgregar(p);
    setTexto('');
    setAbierto(false);
    setIndice(0);
    inputRef.current?.focus();
  };

  const alPresionarEnter = async () => {
    const termino = texto.trim();
    if (!termino) return;
    if (q === termino && resultados.length) return elegir(resultados[Math.min(indice, resultados.length - 1)]);
    const encontrados = await comprasApi.buscarProductos(termino);
    const exacto = encontrados.find((p) => p.exacto) ?? (encontrados.length === 1 ? encontrados[0] : undefined);
    if (exacto) elegir(exacto);
    else if (encontrados.length === 0) notificar.error(`No se encontró "${termino}". Regístralo primero en Productos.`);
    else setAbierto(true);
  };

  return (
    <div className="buscador-venta">
      <span className="input-icon block">
        <input
          ref={inputRef}
          type="text"
          className="form-control input-lg"
          placeholder="Escanea o escribe el producto que llegó…"
          aria-label="Buscar producto"
          autoComplete="off"
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setAbierto(true); setIndice(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIndice((i) => Math.min(i + 1, resultados.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
            if (e.key === 'Enter') { e.preventDefault(); void alPresionarEnter(); }
            if (e.key === 'Escape') setAbierto(false);
          }}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
          onFocus={() => setAbierto(true)}
        />
        <i className={`ace-icon fa ${isFetching ? 'fa-spinner fa-spin' : 'fa-barcode'}`} aria-hidden="true" />
      </span>
      {abierto && q.length > 0 && (
        <ul className="resultados-venta" role="listbox" aria-label="Productos encontrados">
          {resultados.length === 0 && !isFetching && <li className="sin-resultados">No se encontraron productos</li>}
          {resultados.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === indice} className={i === indice ? 'resaltado' : ''}
              onMouseEnter={() => setIndice(i)} onMouseDown={(e) => { e.preventDefault(); elegir(p); }}>
              <span className="resultado-info">
                <strong>{p.descripcion}</strong> <span className="text-muted">{p.presentacion}</span>
                <small>{p.codigo} · {p.laboratorio}</small>
              </span>
              <span className="resultado-datos">
                <span className="badge badge-grey">{p.existencia} en stock</span>
                <strong className="resultado-precio">Bs {p.precio}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
