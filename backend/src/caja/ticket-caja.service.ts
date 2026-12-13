import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { TurnosService } from './turnos.service.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { aMonto } from '../common/dinero.js';

// Ticket térmico de 80 mm (ancho útil ~72 mm) con el arqueo de un turno de caja.
const MM = 72 / 25.4;
const ANCHO = 80 * MM;
const MARGEN = 4 * MM;
const UTIL = ANCHO - MARGEN * 2;
// Columnas: concepto a la izquierda, monto a la derecha.
const COL_MONTO = 22 * MM;

type Movimientos = Awaited<ReturnType<TurnosService['movimientos']>>;

/**
 * Ticket de caja: se puede imprimir en cualquier momento (caja abierta = estado actual)
 * y es el comprobante que se muestra al cerrar.
 */
@Injectable()
export class TicketCajaService {
  constructor(
    private readonly turnos: TurnosService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  async generar(id: number, usuario: UsuarioSesion): Promise<Buffer> {
    const [m, farmacia] = await Promise.all([this.turnos.movimientos(id, usuario), this.configuracion.obtener()]);
    // Se dibuja dos veces: la primera solo para medir el alto (el ticket es un rollo continuo, sin espacio sobrante).
    const alto = await this.dibujar(m, farmacia, usuario, 2000 * MM, true);
    return this.dibujar(m, farmacia, usuario, alto, false) as Promise<Buffer>;
  }

  private dibujar(m: Movimientos, f: { nombre: string; direccion: string; telefono: string }, usuario: UsuarioSesion, alto: number, medir: true): Promise<number>;
  private dibujar(m: Movimientos, f: { nombre: string; direccion: string; telefono: string }, usuario: UsuarioSesion, alto: number, medir: false): Promise<Buffer>;
  private dibujar(m: Movimientos, f: { nombre: string; direccion: string; telefono: string }, usuario: UsuarioSesion, alto: number, medir: boolean): Promise<number | Buffer> {
    const t = m.turno;
    const doc = new PDFDocument({ size: [ANCHO, alto], margin: MARGEN, info: { Title: `Caja N° ${String(t.id).padStart(5, '0')}` } });
    const partes: Buffer[] = [];
    doc.on('data', (p: Buffer) => partes.push(p));
    const fin = new Promise<Buffer>((ok) => doc.on('end', () => ok(Buffer.concat(partes))));
    const fecha = (iso: string | Date) => new Date(iso).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const ahora = new Date();

    // ---- Encabezado
    doc.font('Helvetica').fontSize(8).text(f.nombre, { align: 'center', width: UTIL });
    doc.font('Helvetica-Bold').fontSize(13).text(t.abierta ? 'ARQUEO DE CAJA' : 'CIERRE DE CAJA', { align: 'center', width: UTIL });
    doc.font('Helvetica').fontSize(7.5).text(`Caja N° ${String(t.id).padStart(5, '0')} · Impreso: ${fecha(ahora)}`, { align: 'center', width: UTIL });

    // ---- Información
    this.titulo(doc, 'INFORMACIÓN');
    const dato = (etiqueta: string, valor: string) => {
      const y = doc.y;
      doc.font('Helvetica-Bold').fontSize(8).text(etiqueta, MARGEN, y, { width: 26 * MM });
      doc.font('Helvetica').text(`:  ${valor}`, MARGEN + 26 * MM, y, { width: UTIL - 26 * MM });
    };
    dato('RESPONSABLE', t.usuario.nombre.toUpperCase());
    dato('ESTADO', t.abierta ? 'CAJA ABIERTA' : 'CAJA CERRADA');
    dato('F. APERTURA', fecha(t.abiertaEn));
    dato('F. CIERRE', t.cerradaEn ? fecha(t.cerradaEn) : '—');
    dato('ÚLTIMO N° TICKET', m.ultimoTicket ? String(m.ultimoTicket).padStart(6, '0') : '—');

    // ---- Movimientos en sistema
    this.titulo(doc, 'MOVIMIENTOS EN SISTEMA');
    const i = m.ingresos, e = m.egresos;
    this.subtitulo(doc, 'INGRESOS');
    this.fila(doc, 'Saldo inicial en caja (efectivo)', i.fondo, 1);
    if (Number(i.fondoQr)) this.fila(doc, 'Saldo inicial cuenta QR', i.fondoQr, 1);
    this.fila(doc, `Ventas (${t.ventas})`, i.ventas.total, 1);
    this.fila(doc, 'Efectivo', i.ventas.efectivo, 2);
    this.fila(doc, 'QR', i.ventas.qr, 2);
    this.fila(doc, 'Otros ingresos', i.otros.total, 1);
    if (Number(i.otros.total)) {
      this.fila(doc, 'Efectivo', i.otros.efectivo, 2);
      this.fila(doc, 'QR', i.otros.qr, 2);
    }
    this.fila(doc, 'Descuentos (ref.)', i.descuentos, 1, { subrayar: true });
    this.fila(doc, 'TOTAL INGRESOS', i.total, 0, { negrita: true });

    this.subtitulo(doc, 'EGRESOS');
    this.fila(doc, 'Gastos', e.gastos.total, 1);
    this.fila(doc, 'Efectivo (de la caja)', e.gastos.efectivo, 2);
    this.fila(doc, 'QR', e.gastos.qr, 2, { subrayar: !e.compras.cantidad });
    if (e.compras.cantidad) {
      this.fila(doc, `Compras pagadas de la caja (${e.compras.cantidad})`, e.compras.total, 1);
      this.fila(doc, 'Efectivo (de la caja)', e.compras.efectivo, 2);
      this.fila(doc, 'QR', e.compras.qr, 2, { subrayar: true });
    }
    this.fila(doc, 'TOTAL EGRESOS', e.total, 0, { negrita: true });

    doc.moveDown(0.5);
    this.fila(doc, 'SALDO NETO', m.saldo.total, 0, { negrita: true, grande: true });
    this.fila(doc, 'Efectivo', m.saldo.efectivo, 1);
    this.fila(doc, 'QR', m.saldo.cuentas, 1);
    if (t.anuladas.cantidad) {
      doc.moveDown(0.2).font('Helvetica-Oblique').fontSize(7).fillColor('#555')
        .text(`Ventas anuladas: ${t.anuladas.cantidad} (Bs ${t.anuladas.total}), no suman.`, MARGEN, doc.y, { width: UTIL }).fillColor('#000');
    }

    // ---- Cuadre de caja (solo efectivo: es lo que se cuenta en el cajón)
    this.titulo(doc, 'CUADRE DE CAJA');
    this.fila(doc, 'Efectivo en sistema', t.esperado, 0);
    if (t.contado !== null && t.diferencia !== null) {
      this.fila(doc, 'Dinero contado en caja', t.contado, 0, { subrayar: true });
      const dif = Number(t.diferencia);
      this.fila(doc, dif === 0 ? 'LA CAJA CUADRA' : dif > 0 ? 'SOBRA DINERO' : 'FALTA DINERO', aMonto(Math.abs(Math.round(dif * 100))), 0, { negrita: true });
      if (t.observacion) doc.moveDown(0.2).font('Helvetica').fontSize(7.5).text(`Observación: ${t.observacion}`, MARGEN, doc.y, { width: UTIL });
    } else {
      doc.moveDown(0.2).font('Helvetica-Oblique').fontSize(7.5).text('Caja abierta: el conteo se registra al cerrarla.', MARGEN, doc.y, { width: UTIL, align: 'center' });
    }
    // Cuenta QR: solo referencia (el dueño puede retirar de la cuenta cuando quiera)
    doc.moveDown(0.3);
    this.fila(doc, 'QR en sistema (debe haber en la cuenta)', t.cuentaQr.esperado, 0, { negrita: true });

    // ---- Firmas (solo en el cierre)
    if (!t.abierta) {
      doc.moveDown(2.6);
      const y = doc.y, ancho = UTIL / 2 - 4 * MM;
      doc.moveTo(MARGEN, y).lineTo(MARGEN + ancho, y).moveTo(MARGEN + UTIL - ancho, y).lineTo(MARGEN + UTIL, y).strokeColor('#000').lineWidth(0.6).stroke();
      doc.font('Helvetica').fontSize(7);
      doc.text('Entregué conforme', MARGEN, y + 2, { width: ancho, align: 'center' });
      doc.text('Recibí conforme', MARGEN + UTIL - ancho, y + 2, { width: ancho, align: 'center' });
    }
    doc.moveDown(0.8).font('Helvetica').fontSize(6.5).fillColor('#555').text(`Generado por ${usuario.nombre}`, MARGEN, doc.y, { width: UTIL, align: 'center' }).fillColor('#000');

    const altoUsado = doc.y + MARGEN + 2 * MM;
    if (medir) {
      doc.end();
      return Promise.resolve(altoUsado);
    }
    doc.end();
    return fin;
  }

  /** Título de sección con línea arriba y abajo, como en el ticket impreso. */
  private titulo(doc: PDFKit.PDFDocument, texto: string) {
    doc.moveDown(0.6);
    const y1 = doc.y;
    doc.moveTo(MARGEN, y1).lineTo(ANCHO - MARGEN, y1).lineWidth(0.8).strokeColor('#000').stroke();
    doc.font('Helvetica-Bold').fontSize(9).text(texto, MARGEN, y1 + 2.5, { width: UTIL, align: 'center' });
    const y2 = doc.y + 1;
    doc.moveTo(MARGEN, y2).lineTo(ANCHO - MARGEN, y2).lineWidth(0.8).stroke();
    doc.y = y2 + 4;
  }

  private subtitulo(doc: PDFKit.PDFDocument, texto: string) {
    doc.moveDown(0.3).font('Helvetica-Bold').fontSize(8.5).text(texto, MARGEN, doc.y, { width: UTIL });
  }

  /** Concepto con sangría (nivel) y monto alineado a la derecha. */
  private fila(doc: PDFKit.PDFDocument, concepto: string, monto: string, nivel: number, o: { negrita?: boolean; subrayar?: boolean; grande?: boolean } = {}) {
    const sangria = nivel * 3 * MM;
    const tamano = o.grande ? 9.5 : nivel === 2 ? 7.5 : 8;
    const y = doc.y;
    doc.font(o.negrita ? 'Helvetica-Bold' : 'Helvetica').fontSize(tamano);
    doc.text(concepto, MARGEN + sangria, y, { width: UTIL - sangria - COL_MONTO });
    const yFin = doc.y;
    doc.text(miles(monto), MARGEN + UTIL - COL_MONTO, y, { width: COL_MONTO, align: 'right' });
    doc.y = Math.max(yFin, doc.y);
    if (o.subrayar) {
      doc.moveTo(MARGEN + UTIL - COL_MONTO + 4 * MM, doc.y).lineTo(MARGEN + UTIL, doc.y).lineWidth(0.6).strokeColor('#000').stroke();
      doc.y += 1.5;
    }
  }
}

/** 1234.5 -> "1,234.50" */
function miles(monto: string) {
  const [entero, dec = '00'] = monto.split('.');
  const negativo = entero.startsWith('-');
  const digitos = negativo ? entero.slice(1) : entero;
  return `${negativo ? '-' : ''}${digitos.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${dec.padEnd(2, '0')}`;
}
