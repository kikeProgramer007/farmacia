import { useState } from 'react';
import { fechasDe, type Periodo } from './periodos';

export type PeriodoSinHoy = Exclude<Periodo, 'hoy'>;

/** Período del reporte: botones rápidos + rango personalizado. Devuelve las fechas elegidas. */
export function usePeriodo(inicial: PeriodoSinHoy = '30dias') {
  const [periodo, setPeriodo] = useState<PeriodoSinHoy>(inicial);
  const [rango, setRango] = useState(() => fechasDe(inicial === 'rango' ? '30dias' : inicial));
  const fechas = periodo === 'rango' ? rango : fechasDe(periodo);
  return { periodo, setPeriodo, rango, setRango, ...fechas };
}

