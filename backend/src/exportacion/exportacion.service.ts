import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import { DocumentoCarta, type ColumnaPdf } from '../common/pdf/documento-carta.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { MAXIMO_FILAS, type Celda, type ColumnaExport, type Exportable, type Formato } from './exportacion.types.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const COLOR = { titulo: 'FF0B4A37', cabecera: 'FF167A50', suave: 'FF666666', borde: 'FFD5DEE6', fondoFiltros: 'FFF4F7F5', rojo: 'FFF8D7DA', rojoTexto: 'FFA4262C', gris: 'FFEDEDED', grisTexto: 'FF888888' };

/**
 * Exporta lo que se ve en una pantalla (con sus filtros) a PDF o Excel.
 * Agrega en todos los documentos: logo y datos de la farmacia, título, filtros usados,
 * quién lo generó, cuándo, y la cantidad de registros.
 */
@Injectable()
export class ExportacionService {
  constructor(private readonly configuracion: ConfiguracionService) {}

  async enviar(res: Response, formato: Formato, datos: Exportable, usuario: UsuarioSesion) {
    const [farmacia, logo] = await Promise.all([this.configuracion.obtener(), this.configuracion.logo()]);
    const ahora = new Date();
    const contexto = { farmacia, logo: logo?.datos ?? null, logoTipo: logo?.tipo ?? null, usuario: usuario.nombre, ahora };
    const nombre = `${datos.archivo}_${sello(ahora)}`;
    if (formato === 'pdf') {
      const pdf = await this.pdf(datos, contexto);
      res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}.pdf"`, 'Cache-Control': 'no-store' });
      res.send(pdf);
    } else {
      const xlsx = await this.excel(datos, contexto);
      res.set({ 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="${nombre}.xlsx"`, 'Cache-Control': 'no-store' });
      res.send(xlsx);
    }
  }

  private async pdf(d: Exportable, c: Contexto): Promise<Buffer> {
    const documento = new DocumentoCarta({ farmacia: c.farmacia, titulo: d.titulo, generadoPor: c.usuario, logo: c.logo, horizontal: d.horizontal });
    documento.filtros(d.filtros, detalleGenerado(d, c));
    if (d.resumen?.length) documento.resumen(d.resumen);
    const total = d.columnas.reduce((s, col) => s + col.ancho, 0);
    const columnas: ColumnaPdf[] = d.columnas.map((col) => ({
      titulo: col.titulo,
      ancho: col.ancho / total,
      alinear: col.tipo === 'dinero' || col.tipo === 'entero' ? 'right' : 'left',
    }));
    const filas = d.filas.map((f) => f.map((v, i) => textoCelda(v, d.columnas[i])));
    if (filas.length === 0) documento.parrafo('No hay registros con estos filtros.');
    else {
      const resaltadas = new Map(d.filas.map((f, i) => [filas[i], d.resaltar?.(f)] as const));
      documento.tabla(columnas, filas, d.pie?.map((v, i) => textoCelda(v, d.columnas[i])), (fila) => {
        const r = resaltadas.get(fila);
        return r === 'rojo' ? '#a4262c' : r === 'gris' ? '#888888' : undefined;
      });
    }
    return documento.terminar();
  }

  private async excel(d: Exportable, c: Contexto): Promise<Buffer> {
    const libro = new ExcelJS.Workbook();
    libro.creator = c.farmacia.nombre;
    libro.created = c.ahora;
    const n = d.columnas.length;
    const hoja = libro.addWorksheet(nombreHoja(d.titulo), {
      pageSetup: { orientation: d.horizontal ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    hoja.columns = d.columnas.map((col) => ({ width: Math.max(col.ancho, col.titulo.length + 3) }));

    // Encabezado: logo a la izquierda; nombre, contacto, título y "generado por" a su derecha.
    let primera = 1; // columna donde empieza el texto
    if (c.logo && c.logoTipo) {
      const medida = medidas(c.logo);
      if (medida) {
        const escala = Math.min(130 / medida.ancho, 70 / medida.alto, 1);
        const ancho = medida.ancho * escala;
        const imagen = libro.addImage({ buffer: c.logo as unknown as ExcelJS.Buffer, extension: c.logoTipo === 'image/png' ? 'png' : 'jpeg' });
        hoja.addImage(imagen, { tl: { col: 0, row: 0 }, ext: { width: ancho, height: medida.alto * escala } });
        // Columnas que ocupa el logo (~7 px por unidad de ancho).
        let px = 0;
        while (primera <= n && px < ancho + 8) {
          px += (d.columnas[primera - 1].ancho ?? 10) * 7;
          primera++;
        }
        if (primera > n) primera = n;
      }
    }
    const contacto = [c.farmacia.direccion, c.farmacia.telefono && `Tel.: ${c.farmacia.telefono}`, c.farmacia.email].filter(Boolean).join('  ·  ');
    const lineas: [string, Partial<ExcelJS.Font>][] = [
      [c.farmacia.nombre, { bold: true, size: 14 }],
      [contacto, { size: 9, color: { argb: COLOR.suave } }],
      [d.titulo, { bold: true, size: 12, color: { argb: COLOR.titulo } }],
      [detalleGenerado(d, c), { size: 9, color: { argb: COLOR.suave } }],
    ];
    lineas.forEach(([texto, fuente], i) => {
      const fila = i + 1;
      hoja.mergeCells(fila, primera, fila, Math.max(primera, n));
      const celda = hoja.getCell(fila, primera);
      celda.value = texto;
      celda.font = fuente;
      hoja.getRow(fila).height = i === 0 ? 20 : 16;
    });

    // Filtros y resumen (en un recuadro gris).
    let fila = 6;
    const recuadro = (etiqueta: string, texto: string) => {
      hoja.mergeCells(fila, 1, fila, n);
      const celda = hoja.getCell(fila, 1);
      celda.value = { richText: [{ text: `${etiqueta}: `, font: { bold: true, size: 9, color: { argb: COLOR.suave } } }, { text: texto, font: { size: 9 } }] };
      celda.alignment = { wrapText: true, vertical: 'middle' };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.fondoFiltros } };
      hoja.getRow(fila).height = Math.max(18, Math.ceil(texto.length / Math.max(40, d.columnas.reduce((s, col) => s + col.ancho, 0))) * 14);
      fila++;
    };
    recuadro('Filtros', d.filtros.length ? d.filtros.map((f) => `${f.etiqueta}: ${f.valor}`).join('   ·   ') : 'Sin filtros (todos los registros)');
    if (d.resumen?.length) recuadro('Resumen', d.resumen.map((r) => `${r.etiqueta}: ${r.valor}`).join('   ·   '));

    // Tabla
    const filaCabecera = fila + 1;
    const cabecera = hoja.getRow(filaCabecera);
    d.columnas.forEach((col, i) => {
      const celda = cabecera.getCell(i + 1);
      celda.value = col.titulo;
      celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.cabecera } };
      celda.alignment = { vertical: 'middle', horizontal: col.tipo === 'dinero' || col.tipo === 'entero' ? 'right' : 'left' };
    });
    cabecera.height = 20;
    d.filas.forEach((f, i) => {
      const r = hoja.getRow(filaCabecera + 1 + i);
      f.forEach((v, j) => escribir(r.getCell(j + 1), v, d.columnas[j]));
      const marca = d.resaltar?.(f);
      if (marca) {
        r.eachCell({ includeEmpty: true }, (celda) => {
          celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: marca === 'rojo' ? COLOR.rojo : COLOR.gris } };
          celda.font = { color: { argb: marca === 'rojo' ? COLOR.rojoTexto : COLOR.grisTexto } };
        });
      }
    });
    if (d.filas.length === 0) hoja.getCell(filaCabecera + 1, 1).value = 'No hay registros con estos filtros.';
    if (d.pie && d.filas.length) {
      const r = hoja.getRow(filaCabecera + 1 + d.filas.length);
      d.pie.forEach((v, j) => escribir(r.getCell(j + 1), v, d.columnas[j]));
      r.eachCell((celda) => {
        celda.font = { bold: true };
        celda.border = { top: { style: 'thin', color: { argb: 'FF999999' } } };
      });
    }
    hoja.autoFilter = { from: { row: filaCabecera, column: 1 }, to: { row: filaCabecera, column: n } };
    hoja.views = [{ state: 'frozen', ySplit: filaCabecera }];
    return Buffer.from(await libro.xlsx.writeBuffer());
  }
}

interface Contexto {
  farmacia: { nombre: string; direccion: string; telefono: string; email: string };
  logo: Buffer | null;
  logoTipo: string | null;
  usuario: string;
  ahora: Date;
}

function detalleGenerado(d: Exportable, c: Contexto) {
  const cuando = c.ahora.toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' });
  const registros = `${d.filas.length} registro${d.filas.length === 1 ? '' : 's'}`;
  const recorte = d.recortado ? ` (se muestran los primeros ${MAXIMO_FILAS}; usa filtros para acotar)` : '';
  return `Generado por ${c.usuario} el ${cuando}  ·  ${registros}${recorte}`;
}

function dos(n: number) {
  return String(n).padStart(2, '0');
}

function sello(f: Date) {
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}_${dos(f.getHours())}${dos(f.getMinutes())}`;
}

function textoCelda(v: Celda, col?: ColumnaExport): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    const fecha = `${dos(v.getDate())}/${dos(v.getMonth() + 1)}/${v.getFullYear()}`;
    return col?.tipo === 'fechaHora' ? `${fecha} ${dos(v.getHours())}:${dos(v.getMinutes())}` : fecha;
  }
  if (typeof v === 'number' && col?.tipo === 'dinero') return v.toFixed(2);
  return String(v);
}

function escribir(celda: ExcelJS.Cell, v: Celda, col?: ColumnaExport) {
  if (v instanceof Date) {
    // Excel no tiene zona horaria: se guarda la hora local tal cual.
    celda.value = new Date(v.getTime() - v.getTimezoneOffset() * 60_000);
    celda.numFmt = col?.tipo === 'fechaHora' ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy';
    return;
  }
  celda.value = v;
  if (typeof v === 'number') celda.numFmt = col?.tipo === 'dinero' ? '#,##0.00' : '0';
}

/** Nombre de hoja válido para Excel (máx. 31, sin : \ / ? * [ ]). */
function nombreHoja(titulo: string) {
  return titulo.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Datos';
}

/** Ancho y alto de un PNG o JPG (para ubicar el logo sin deformarlo). */
function medidas(b: Buffer): { ancho: number; alto: number } | null {
  if (b.length > 24 && b.toString('hex', 0, 8) === '89504e470d0a1a0a') return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marca = b[i + 1];
      const largo = b.readUInt16BE(i + 2);
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
      }
      i += 2 + largo;
    }
  }
  return null;
}
