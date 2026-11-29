import PDFDocument from 'pdfkit';

/**
 * Documento PDF tamaño carta para reportes imprimibles.
 *
 * Arma lo que se repite en todos los reportes: encabezado con los datos de la
 * farmacia, cuadros de resumen, tablas que continúan en la página siguiente
 * (repitiendo los títulos de columna) y pie con "Página X de Y".
 *
 *   const pdf = new DocumentoCarta({ farmacia, titulo: 'Reporte de ventas', subtitulo, generadoPor });
 *   pdf.resumen([{ etiqueta: 'Total', valor: 'Bs 120.00' }]);
 *   pdf.seccion('Ventas por día');
 *   pdf.tabla(columnas, filas);
 *   const buffer = await pdf.terminar();
 */

const MARGEN = 40;
const ANCHO_PAGINA = 612; // 8.5" x 72
const ALTO_PAGINA = 792; // 11" x 72
const UTIL = ANCHO_PAGINA - MARGEN * 2;
const LIMITE_INFERIOR = ALTO_PAGINA - MARGEN - 18; // deja lugar al pie

const COLOR = {
  titulo: '#2679b5', // azul de los títulos de Ace
  texto: '#222222',
  suave: '#666666',
  borde: '#d5dee6',
  cabecera: '#eef3f7',
  cebra: '#f8fafb',
};

export interface DatosFarmacia {
  nombre: string;
  direccion: string;
  telefono: string;
  email: string;
}

export interface ColumnaPdf {
  titulo: string;
  /** Fracción del ancho útil (la suma de todas debería ser 1). */
  ancho: number;
  alinear?: 'left' | 'right' | 'center';
}

export interface OpcionesDocumento {
  farmacia: DatosFarmacia;
  titulo: string;
  subtitulo?: string;
  generadoPor: string;
}

export class DocumentoCarta {
  private readonly doc: PDFKit.PDFDocument;
  private readonly partes: Buffer[] = [];
  private readonly fin: Promise<Buffer>;

  constructor(private readonly opciones: OpcionesDocumento) {
    this.doc = new PDFDocument({
      size: 'LETTER',
      margin: MARGEN,
      bufferPages: true, // permite escribir "Página X de Y" al final
      info: { Title: opciones.titulo, Author: opciones.farmacia.nombre },
    });
    this.doc.on('data', (p: Buffer) => this.partes.push(p));
    this.fin = new Promise((ok) => this.doc.on('end', () => ok(Buffer.concat(this.partes))));
    this.encabezado();
  }

  /** Cuadros con los indicadores principales (hasta 4 por fila). */
  resumen(datos: { etiqueta: string; valor: string }[]) {
    const porFila = Math.min(4, datos.length);
    const separacion = 8;
    const ancho = (UTIL - separacion * (porFila - 1)) / porFila;
    const alto = 40;
    for (let i = 0; i < datos.length; i += porFila) {
      this.asegurarEspacio(alto + 6);
      const y = this.doc.y;
      datos.slice(i, i + porFila).forEach((d, j) => {
        const x = MARGEN + j * (ancho + separacion);
        this.doc.roundedRect(x, y, ancho, alto, 3).lineWidth(0.7).strokeColor(COLOR.borde).stroke();
        this.doc.font('Helvetica').fontSize(7).fillColor(COLOR.suave).text(d.etiqueta.toUpperCase(), x + 8, y + 7, { width: ancho - 16, characterSpacing: 0.3 });
        this.doc.font('Helvetica-Bold').fontSize(12).fillColor(COLOR.texto).text(d.valor, x + 8, y + 19, { width: ancho - 16 });
      });
      this.doc.x = MARGEN;
      this.doc.y = y + alto + 6;
    }
    this.doc.moveDown(0.6);
  }

  /** Título de sección. Si queda muy abajo en la página, pasa a la siguiente. */
  seccion(titulo: string, nota?: string) {
    this.asegurarEspacio(60);
    this.doc.moveDown(0.4);
    this.doc.font('Helvetica-Bold').fontSize(11).fillColor(COLOR.titulo).text(titulo, MARGEN, this.doc.y, { width: UTIL });
    if (nota) this.doc.font('Helvetica').fontSize(7.5).fillColor(COLOR.suave).text(nota, { width: UTIL });
    this.doc.moveDown(0.3);
  }

  /** Párrafo de texto simple (ej: "No hubo ventas en el período"). */
  parrafo(texto: string) {
    this.asegurarEspacio(20);
    this.doc.font('Helvetica').fontSize(9).fillColor(COLOR.suave).text(texto, MARGEN, this.doc.y, { width: UTIL });
    this.doc.moveDown(0.5);
  }

  /** Líneas para firmar, una al lado de otra (ej: "Entregué conforme", "Recibí conforme"). */
  firmas(etiquetas: string[]) {
    this.asegurarEspacio(62);
    const y = this.doc.y + 38;
    const ancho = UTIL / etiquetas.length;
    etiquetas.forEach((etiqueta, i) => {
      const x = MARGEN + i * ancho + 20;
      this.doc.moveTo(x, y).lineTo(x + ancho - 40, y).lineWidth(0.7).strokeColor('#555').stroke();
      this.doc.font('Helvetica').fontSize(8.5).fillColor(COLOR.texto).text(etiqueta, x, y + 4, { width: ancho - 40, align: 'center' });
    });
    this.doc.x = MARGEN;
    this.doc.y = y + 20;
  }

  /**
   * Tabla con cebra; si no entra en la página continúa en la siguiente repitiendo la cabecera.
   * `colorFila` permite resaltar filas (ej: vencidos en rojo).
   */
  tabla(columnas: ColumnaPdf[], filas: string[][], pie?: string[], colorFila?: (fila: string[]) => string | undefined) {
    const anchos = columnas.map((c) => c.ancho * UTIL);
    const xs = anchos.map((_, i) => MARGEN + anchos.slice(0, i).reduce((s, a) => s + a, 0));
    const pad = 4;

    const altoFila = (celdas: string[], fuente: string) => {
      this.doc.font(fuente).fontSize(8.5);
      return Math.max(...celdas.map((t, i) => this.doc.heightOfString(t, { width: anchos[i] - pad * 2 }))) + pad * 2;
    };

    const dibujarFila = (celdas: string[], opciones: { fuente: string; fondo?: string; lineaArriba?: boolean; color?: string }) => {
      const alto = altoFila(celdas, opciones.fuente);
      const y = this.doc.y;
      if (opciones.fondo) this.doc.rect(MARGEN, y, UTIL, alto).fill(opciones.fondo);
      if (opciones.lineaArriba) this.doc.moveTo(MARGEN, y).lineTo(MARGEN + UTIL, y).lineWidth(0.8).strokeColor('#999').stroke();
      this.doc.font(opciones.fuente).fontSize(8.5).fillColor(opciones.color ?? COLOR.texto);
      celdas.forEach((texto, i) => {
        this.doc.text(texto, xs[i] + pad, y + pad, { width: anchos[i] - pad * 2, align: columnas[i].alinear ?? 'left' });
      });
      this.doc.x = MARGEN;
      this.doc.y = y + alto;
      return alto;
    };

    const cabecera = () => {
      dibujarFila(columnas.map((c) => c.titulo), { fuente: 'Helvetica-Bold', fondo: COLOR.cabecera });
    };

    this.asegurarEspacio(altoFila(columnas.map((c) => c.titulo), 'Helvetica-Bold') + 40);
    cabecera();
    filas.forEach((fila, i) => {
      if (this.doc.y + altoFila(fila, 'Helvetica') > LIMITE_INFERIOR) {
        this.doc.addPage();
        cabecera();
      }
      const color = colorFila?.(fila);
      dibujarFila(fila, { fuente: color ? 'Helvetica-Bold' : 'Helvetica', fondo: i % 2 === 1 ? COLOR.cebra : undefined, color });
    });
    if (pie) {
      if (this.doc.y + altoFila(pie, 'Helvetica-Bold') > LIMITE_INFERIOR) {
        this.doc.addPage();
        cabecera();
      }
      dibujarFila(pie, { fuente: 'Helvetica-Bold', lineaArriba: true });
    }
    this.doc.moveDown(0.8);
  }

  /** Cierra el documento y devuelve el PDF. */
  terminar(): Promise<Buffer> {
    const generado = new Date().toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' });
    const { start, count } = this.doc.bufferedPageRange();
    for (let i = start; i < start + count; i++) {
      this.doc.switchToPage(i);
      // Sin margen inferior para que escribir en el pie no cree otra página.
      const margenOriginal = this.doc.page.margins.bottom;
      this.doc.page.margins.bottom = 0;
      const y = ALTO_PAGINA - MARGEN + 6;
      this.doc.moveTo(MARGEN, y - 6).lineTo(MARGEN + UTIL, y - 6).lineWidth(0.5).strokeColor(COLOR.borde).stroke();
      this.doc.font('Helvetica').fontSize(7).fillColor(COLOR.suave);
      this.doc.text(`${this.opciones.farmacia.nombre} · ${this.opciones.titulo} · Generado el ${generado} por ${this.opciones.generadoPor}`, MARGEN, y, {
        width: UTIL - 80,
        lineBreak: false,
      });
      this.doc.text(`Página ${i - start + 1} de ${count}`, MARGEN + UTIL - 80, y, { width: 80, align: 'right', lineBreak: false });
      this.doc.page.margins.bottom = margenOriginal;
    }
    this.doc.end();
    return this.fin;
  }

  private encabezado() {
    const { farmacia, titulo, subtitulo } = this.opciones;
    const doc = this.doc;
    doc.font('Helvetica-Bold').fontSize(15).fillColor(COLOR.texto).text(farmacia.nombre, MARGEN, MARGEN, { width: UTIL });
    const contacto = [farmacia.direccion, farmacia.telefono && `Tel.: ${farmacia.telefono}`, farmacia.email].filter(Boolean).join('  ·  ');
    if (contacto) doc.font('Helvetica').fontSize(8).fillColor(COLOR.suave).text(contacto, { width: UTIL });
    doc.moveDown(0.5);
    doc.moveTo(MARGEN, doc.y).lineTo(MARGEN + UTIL, doc.y).lineWidth(1).strokeColor(COLOR.titulo).stroke();
    doc.moveDown(0.6);
    doc.font('Helvetica-Bold').fontSize(13).fillColor(COLOR.titulo).text(titulo, MARGEN, doc.y, { width: UTIL });
    if (subtitulo) doc.font('Helvetica').fontSize(9).fillColor(COLOR.suave).text(subtitulo, { width: UTIL });
    doc.moveDown(0.8);
  }

  private asegurarEspacio(alto: number) {
    if (this.doc.y + alto > LIMITE_INFERIOR) this.doc.addPage();
  }
}
