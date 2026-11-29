import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { ReportesService } from './reportes.service.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import type { RotacionQuery } from './reportes.schemas.js';

const AZUL = 'FF2679B5';
const ROJO_FONDO = 'FFF8D7DA';
const ROJO_TEXTO = 'FFA4262C';
const NARANJA_FONDO = 'FFFDEBD9';
const NARANJA_TEXTO = 'FFC0392B';

interface Columna {
  titulo: string;
  clave: string;
  ancho: number;
  formato?: string;
}

/** Reportes en Excel (.xlsx): se abren en Excel o LibreOffice y se pueden filtrar y ordenar. */
@Injectable()
export class ReportesExcelService {
  constructor(
    private readonly reportes: ReportesService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  /** Lotes vencidos y por vencer (en rojo / naranja) + agotados y stock bajo. */
  async vencimientos(): Promise<Buffer> {
    const [venc, faltantes, farmacia] = await Promise.all([
      this.reportes.vencimientos(),
      this.reportes.faltantes(),
      this.configuracion.obtener(),
    ]);
    const libro = nuevoLibro(farmacia.nombre);
    const hoy = new Date().toLocaleDateString('es-BO');

    const hoja = libro.addWorksheet('Vencimientos', { views: [{ state: 'frozen', ySplit: 3 }] });
    encabezado(hoja, `${farmacia.nombre} — Vencidos y por vencer (próximos ${venc.diasPorVencer} días) al ${hoy}`, [
      { titulo: 'Código', clave: 'codigo', ancho: 16 },
      { titulo: 'Producto', clave: 'descripcion', ancho: 42 },
      { titulo: 'Laboratorio', clave: 'laboratorio', ancho: 18 },
      { titulo: 'Lote', clave: 'numero', ancho: 12 },
      { titulo: 'Vence', clave: 'vencimiento', ancho: 12, formato: 'dd/mm/yyyy' },
      { titulo: 'Días', clave: 'dias', ancho: 8 },
      { titulo: 'Saldo', clave: 'existencia', ancho: 9 },
      { titulo: 'Estado', clave: 'estado', ancho: 13 },
    ]);
    for (const l of venc.lotes) {
      const fila = hoja.addRow({
        codigo: l.codigo,
        descripcion: l.descripcion,
        laboratorio: l.laboratorio,
        numero: l.numero || '—',
        vencimiento: new Date(`${l.vencimiento}T12:00:00`),
        dias: l.diasRestantes,
        existencia: l.existencia,
        estado: l.estado === 'vencido' ? 'VENCIDO' : 'Por vencer',
      });
      pintar(fila, l.estado === 'vencido' ? ROJO_FONDO : NARANJA_FONDO, l.estado === 'vencido' ? ROJO_TEXTO : NARANJA_TEXTO);
    }
    if (venc.lotes.length === 0) hoja.addRow({ descripcion: 'No hay lotes vencidos ni por vencer.' });
    filtro(hoja, 8);

    const hoja2 = libro.addWorksheet('Agotados y stock bajo', { views: [{ state: 'frozen', ySplit: 3 }] });
    encabezado(hoja2, `${farmacia.nombre} — Agotados y con stock bajo al ${hoy}`, [
      { titulo: 'Código', clave: 'codigo', ancho: 16 },
      { titulo: 'Producto', clave: 'descripcion', ancho: 42 },
      { titulo: 'Laboratorio', clave: 'laboratorio', ancho: 18 },
      { titulo: 'Stock', clave: 'existencia', ancho: 9 },
      { titulo: 'Mínimo', clave: 'stockMinimo', ancho: 9 },
      { titulo: 'Estado', clave: 'estado', ancho: 13 },
    ]);
    for (const f of faltantes) {
      const fila = hoja2.addRow({ ...f, estado: f.estado === 'agotado' ? 'AGOTADO' : 'Stock bajo' });
      if (f.estado === 'agotado') pintar(fila, ROJO_FONDO, ROJO_TEXTO);
    }
    if (faltantes.length === 0) hoja2.addRow({ descripcion: 'Todos los productos tienen stock suficiente.' });
    filtro(hoja2, 6);

    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  /** Productos de mayor rotación con días de stock y compra sugerida. */
  async rotacion(query: RotacionQuery): Promise<Buffer> {
    const [datos, farmacia] = await Promise.all([this.reportes.rotacion(query), this.configuracion.obtener()]);
    const libro = nuevoLibro(farmacia.nombre);
    const hoja = libro.addWorksheet('Rotación', { views: [{ state: 'frozen', ySplit: 3 }] });
    encabezado(hoja, `${farmacia.nombre} — Mayor rotación del ${fecha(query.desde)} al ${fecha(query.hasta)} (compra sugerida para ${datos.objetivo} días)`, [
      { titulo: '#', clave: 'n', ancho: 5 },
      { titulo: 'Código', clave: 'codigo', ancho: 16 },
      { titulo: 'Producto', clave: 'descripcion', ancho: 40 },
      { titulo: 'Laboratorio', clave: 'laboratorio', ancho: 16 },
      { titulo: 'Vendidas', clave: 'unidades', ancho: 10 },
      { titulo: 'Por día', clave: 'porDia', ancho: 9, formato: '0.00' },
      { titulo: 'Stock', clave: 'stock', ancho: 9 },
      { titulo: 'Días de stock', clave: 'diasStock', ancho: 13 },
      { titulo: 'Comprar', clave: 'sugerido', ancho: 10 },
      { titulo: 'Vendido (Bs)', clave: 'total', ancho: 13, formato: '#,##0.00' },
    ]);
    datos.productos.forEach((p, i) => {
      const fila = hoja.addRow({ ...p, n: i + 1, total: Number(p.total), diasStock: p.diasStock ?? '—' });
      if (p.diasStock !== null && p.diasStock < 7) pintar(fila, ROJO_FONDO, ROJO_TEXTO);
    });
    filtro(hoja, 10);
    return Buffer.from(await libro.xlsx.writeBuffer());
  }
}

function nuevoLibro(autor: string) {
  const libro = new ExcelJS.Workbook();
  libro.creator = autor;
  libro.created = new Date();
  return libro;
}

/** Fila 1: título; fila 3: cabecera azul con texto blanco. */
function encabezado(hoja: ExcelJS.Worksheet, titulo: string, columnas: Columna[]) {
  hoja.columns = columnas.map((c) => ({ key: c.clave, width: c.ancho, style: c.formato ? { numFmt: c.formato } : {} }));
  hoja.getCell('A1').value = titulo;
  hoja.getCell('A1').font = { bold: true, size: 13, color: { argb: AZUL } };
  const cabecera = hoja.getRow(3);
  columnas.forEach((c, i) => (cabecera.getCell(i + 1).value = c.titulo));
  cabecera.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cabecera.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } };
    celda.alignment = { vertical: 'middle' };
  });
  cabecera.height = 18;
}

function pintar(fila: ExcelJS.Row, fondo: string, texto: string) {
  fila.eachCell({ includeEmpty: true }, (celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fondo } };
    celda.font = { color: { argb: texto }, bold: true };
  });
}

function filtro(hoja: ExcelJS.Worksheet, columnas: number) {
  hoja.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: columnas } };
}

function fecha(iso: string) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
