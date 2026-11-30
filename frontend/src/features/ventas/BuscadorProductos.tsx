import { useEffect, useRef, useState } from 'react';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { notificar } from '@/shared/lib/notificar';
import { formatearFecha, textoStock } from '@/features/productos/fechas';
import { ventasApi } from './api';
import { useBuscarProductosVenta } from './hooks';
import type { LoteVenta, ProductoVenta } from './types';

interface Props {
  /** Agregar el producto con el lote que vence primero (Enter o lector de código). */
  onAgregar: (producto: ProductoVenta) => void;
  /** Agregar un lote concreto (clic en el lote). */
  onAgregarLote: (producto: ProductoVenta, lote: LoteVenta) => void;
  /** Cambia cada vez que hay que volver a poner el foco en el buscador (ej: venta nueva). */
  enfocar: number;
}

// Buscador de la caja:
// - Cada medicamento muestra sus lotes: el que vence primero va adelante y, si está por vencer, en rojo.
// - Enter (o el lector de código de barras) agrega el lote que vence primero.
// - Clic en un lote agrega ese lote.
export function BuscadorProductos({ onAgregar, onAgregarLote, enfocar }: Props) {
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = useDebounce(texto.trim(), 200);
  const { data: resultados = [], isFetching } = useBuscarProductosVenta(q);

  useEffect(() => inputRef.current?.focus(), [enfocar]);

  // Deja el buscador limpio y con el foco, listo para el siguiente escaneo.
  const limpiar = () => {
    setTexto('');
    setAbierto(false);
    setIndice(0);
    inputRef.current?.focus();
  };

  const agregar = (p: ProductoVenta) => {
    onAgregar(p);
    limpiar();
  };

  const agregarLote = (p: ProductoVenta, lote: LoteVenta) => {
    if (lote.estado === 'vencido') {
      notificar.error('Ese lote está vencido y no se puede vender. Retíralo de la estantería.');
      return;
    }
    onAgregarLote(p, lote);
    limpiar();
  };

  const alPresionarEnter = async () => {
    const termino = texto.trim();
    if (!termino) return;
    // Si los resultados en pantalla son de este mismo texto, usar el resaltado.
    if (q === termino && resultados.length) return agregar(resultados[Math.min(indice, resultados.length - 1)]);
    // Lector de código de barras: es más rápido que la búsqueda con demora, se consulta al instante.
    const encontrados = await ventasApi.buscarProductos(termino);
    const exacto = encontrados.find((p) => p.coincidenciaExacta) ?? (encontrados.length === 1 ? encontrados[0] : undefined);
    if (exacto) agregar(exacto);
    else if (encontrados.length === 0) {
      notificar.error(`No se encontró "${termino}"`);
      limpiar();
    } else setAbierto(true);
  };

  const visibles = abierto && q.length > 0;

  return (
    <div className="buscador-venta">
      <span className="input-icon block">
        <input
          ref={inputRef}
          type="text"
          className="form-control input-lg"
          placeholder="Escanea el código de barras o escribe el nombre del producto…"
          aria-label="Buscar producto"
          autoComplete="off"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            setIndice(0);
          }}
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

      {visibles && (
        <ul className="resultados-venta" role="listbox" aria-label="Productos encontrados">
          {resultados.length === 0 && !isFetching && <li className="sin-resultados">No se encontraron productos</li>}
          {resultados.length === 0 && isFetching && (
            <li className="sin-resultados"><i className="fa fa-spinner fa-spin" aria-hidden="true" /> Buscando…</li>
          )}
          {resultados.map((p, i) => {
            const vendibles = p.lotes.filter((l) => l.estado !== 'vencido');
            const agotado = vendibles.length === 0;
            return (
              <li
                key={p.id}
                role="option"
                aria-selected={i === indice}
                aria-disabled={agotado}
                className={`resultado-producto${i === indice ? ' resaltado' : ''}${agotado ? ' bloqueado' : ''}`}
                onMouseEnter={() => setIndice(i)}
                onMouseDown={(e) => { e.preventDefault(); agregar(p); }}
              >
                <div className="resultado-fila">
                  <span className="resultado-foto" aria-hidden="true">
                    {p.imagen ? <img src={p.imagen} alt="" /> : <i className="ace-icon fa fa-medkit" />}
                  </span>
                  <span className="resultado-info">
                    <strong>{p.descripcion}</strong> <span className="text-muted">{p.presentacion}</span>
                    <small>{p.codigo} · {p.laboratorio}</small>
                  </span>
                  <span className="resultado-datos">
                    {agotado ? (
                      <span className="label label-danger">{p.lotes.length ? 'Solo lotes vencidos' : 'Agotado'}</span>
                    ) : (
                      <span className="badge badge-success">{textoStock(p.existencia, p.unidadesPorEnvase, p.presentacion)} en stock</span>
                    )}
                    <strong className="resultado-precio">Bs {p.precio}</strong>
                    {p.precioUnidad && <small className="resultado-precio-unidad">unid. Bs {p.precioUnidad}</small>}
                  </span>
                </div>
                {p.lotes.length > 0 && (
                  <div className="resultado-lotes">
                    {p.lotes.map((l, n) => (
                      <button
                        key={l.id}
                        type="button"
                        className={`chip-lote chip-${l.estado}${n === 0 && l.estado !== 'vencido' ? ' chip-sugerido' : ''}`}
                        title={l.estado === 'vencido' ? 'Vencido: no se puede vender' : 'Agregar este lote'}
                        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); agregarLote(p, l); }}
                      >
                        {l.vencimiento ? `Vence ${formatearFecha(l.vencimiento)}` : 'No vence'} · {textoStock(l.existencia, p.unidadesPorEnvase, p.presentacion)}
                        {l.estado === 'por_vencer' && <strong> ¡por vencer!</strong>}
                        {l.estado === 'vencido' && <strong> VENCIDO</strong>}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
