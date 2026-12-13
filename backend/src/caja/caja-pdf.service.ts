import { Injectable } from '@nestjs/common';
import { CajaService } from './caja.service.js';
import { TurnosService } from './turnos.service.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import { DocumentoCarta } from '../common/pdf/documento-carta.js';
import { aMonto } from '../common/dinero.js';
import type { ArqueoQuery } from './caja.schemas.js';

/** Arqueo de caja imprimible (tamaño carta), para firmar al cerrar el turno. */
@Injectable()
export class CajaPdfService {
  constructor(
    private readonly caja: CajaService,
    private readonly turnos: TurnosService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  /** Logo de la farmacia para el encabezado del PDF (null si no tiene). */
  private async logo() {
    return (await this.configuracion.logo())?.datos ?? null;
  }

  /** Comprobante de cierre de un turno de caja, para firmar. */
  async cierre(id: number, usuario: UsuarioSesion): Promise<Buffer> {
    const [t, farmacia] = await Promise.all([this.turnos.obtener(id, usuario), this.configuracion.obtener()]);
    const hora = (iso: string) => new Date(iso).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' });
    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: `${t.abierta ? 'Estado' : 'Cierre'} de caja N° ${String(t.id).padStart(5, '0')}`,
      subtitulo: `${t.usuario.nombre} · Abierta ${hora(t.abiertaEn)}${t.cerradaEn ? ` · Cerrada ${hora(t.cerradaEn)}` : ' · Todavía abierta'}`,
      generadoPor: usuario.nombre,
    });
    pdf.resumen([
      { etiqueta: 'Ventas', valor: String(t.ventas) },
      { etiqueta: 'Total vendido', valor: `Bs ${miles(t.total)}` },
      { etiqueta: 'Cobrado por QR', valor: `Bs ${miles(t.qr)}` },
      { etiqueta: 'Anuladas', valor: t.anuladas.cantidad ? `${t.anuladas.cantidad} (Bs ${miles(t.anuladas.total)})` : '0' },
    ]);
    pdf.seccion('Efectivo');
    const columnas = [{ titulo: 'Concepto', ancho: 0.7 }, { titulo: 'Monto (Bs)', ancho: 0.3, alinear: 'right' as const }];
    const filas = [
      ['Fondo inicial', miles(t.montoInicial)],
      ['Ventas en efectivo', miles(t.efectivo)],
      ...(t.gastos.cantidad ? [[`Gastos pagados de la caja (${t.gastos.cantidad})`, `-${miles(t.gastos.total)}`]] : []),
      ...(t.compras.cantidad ? [[`Compras pagadas de la caja (${t.compras.cantidad})`, `-${miles(t.compras.total)}`]] : []),
      ['Efectivo esperado', miles(t.esperado)],
      ...(t.contado !== null ? [['Efectivo contado', miles(t.contado)]] : []),
    ];
    const dif = t.diferencia === null ? null : Number(t.diferencia);
    pdf.tabla(
      columnas,
      filas,
      dif === null ? undefined : [dif === 0 ? 'Cuadra exacto' : dif > 0 ? 'Sobrante' : 'Faltante', miles(Math.abs(dif).toFixed(2))],
    );
    const q = t.cuentaQr;
    pdf.seccion('Cuenta QR', 'Referencia: el dueño puede retirar de la cuenta cuando quiera.');
    pdf.tabla(
      columnas,
      [
        ['Saldo QR al abrir', miles(q.inicial)],
        ['Ventas por QR', miles(q.ventas)],
        ...(Number(q.otrosIngresos) ? [['Otros ingresos por QR', miles(q.otrosIngresos)]] : []),
        ...(Number(q.gastos) ? [['Gastos pagados por QR', `-${miles(q.gastos)}`]] : []),
        ...(Number(q.compras) ? [['Compras pagadas por QR', `-${miles(q.compras)}`]] : []),
      ],
      ['QR que debe haber en la cuenta', miles(q.esperado)],
    );
    if (t.observacion) pdf.parrafo(`Observación: ${t.observacion}`);
    pdf.firmas(['Entregué conforme', 'Recibí conforme']);
    return pdf.terminar();
  }

  async arqueo(query: ArqueoQuery, usuario: UsuarioSesion): Promise<Buffer> {
    const generadoPor = usuario.nombre;
    const [a, farmacia] = await Promise.all([this.caja.arqueo(query, usuario), this.configuracion.obtener()]);
    const vendedor = query.usuarioId ? a.porVendedor.find((v) => v.id === query.usuarioId)?.nombre : null;
    const [anio, mes, dia] = query.fecha.split('-').map(Number);
    const fechaTexto = new Date(anio, mes - 1, dia).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: 'Arqueo de caja',
      subtitulo: a.caja
        ? `Caja N° ${String(a.caja.id).padStart(5, '0')} · ${a.caja.usuario.nombre}${a.caja.cerradaEn ? ' · Cerrada' : ' · Abierta'}`
        : `${fechaTexto}${vendedor ? ` · Vendedor: ${vendedor}` : ' · Todas las cajas'}`,
      generadoPor,
    });

    pdf.resumen([
      { etiqueta: 'Total vendido', valor: `Bs ${miles(a.total)}` },
      { etiqueta: a.gastos.cantidad ? 'Ganancia neta' : 'Ganancia', valor: a.gastos.cantidad ? `Bs ${miles(a.gananciaNeta)}` : `Bs ${miles(a.ganancia)} (${a.margen} %)` },
      { etiqueta: 'Ventas', valor: String(a.ventas) },
      { etiqueta: 'Anuladas', valor: a.anuladas.cantidad ? `${a.anuladas.cantidad} (Bs ${miles(a.anuladas.total)})` : '0' },
    ]);

    const r = a.resumen;
    // Árbol con sangría (las fuentes del PDF no tienen los caracteres de líneas).
    const rama = (nivel: number, texto: string) => `${'      '.repeat(nivel)}${nivel ? '· ' : ''}${texto}`;
    const TITULOS = ['INGRESOS', 'EGRESOS', 'SALDO NETO'];
    pdf.seccion('Ingresos y egresos que afectan el arqueo');
    pdf.tabla(
      [{ titulo: 'Concepto', ancho: 0.7 }, { titulo: 'Monto (Bs)', ancho: 0.3, alinear: 'right' }],
      [
        ['INGRESOS', miles(r.ingresos.total)],
        [rama(1, `Fondo inicial en caja${r.ingresos.fondo.cajas > 1 ? ` (${r.ingresos.fondo.cajas} cajas)` : ''}`), miles(r.ingresos.fondo.total)],
        ...(Number(r.ingresos.fondo.qr)
          ? [[rama(2, 'Efectivo'), miles(r.ingresos.fondo.efectivo)], [rama(2, 'Saldo cuenta QR'), miles(r.ingresos.fondo.qr)]]
          : []),
        [rama(1, 'Ventas'), miles(r.ingresos.ventas.total)],
        [rama(2, 'Efectivo'), miles(r.ingresos.ventas.efectivo)],
        [rama(2, 'QR'), miles(r.ingresos.ventas.qr)],
        ...(Number(r.ingresos.otros.total)
          ? [
              [rama(1, 'Otros ingresos'), miles(r.ingresos.otros.total)],
              [rama(2, 'Efectivo (a la caja)'), miles(r.ingresos.otros.efectivo)],
              [rama(2, 'QR'), miles(r.ingresos.otros.qr)],
            ]
          : []),
        [rama(1, 'Descuentos otorgados (referencia)'), miles(r.ingresos.descuentos)],
        ['EGRESOS', miles(r.egresos.total)],
        [rama(1, 'Gastos'), miles(r.egresos.gastos.total)],
        [rama(2, 'Efectivo (de la caja)'), miles(r.egresos.gastos.efectivo)],
        [rama(2, 'QR'), miles(r.egresos.gastos.qr)],
        ...(r.egresos.compras.cantidad
          ? [
              [rama(1, `Compras pagadas de la caja (${r.egresos.compras.cantidad})`), miles(r.egresos.compras.total)],
              [rama(2, 'Efectivo (de la caja)'), miles(r.egresos.compras.efectivo)],
              [rama(2, 'QR'), miles(r.egresos.compras.qr)],
            ]
          : []),
        ['SALDO NETO', miles(r.saldo.total)],
        [rama(1, 'Efectivo (debe haber en el cajón)'), miles(r.saldo.efectivo)],
        [rama(1, 'QR (debe haber en la cuenta, referencia)'), miles(r.saldo.cuentas)],
      ],
      undefined,
      (fila) => (TITULOS.includes(fila[0]) ? '#222222' : undefined),
    );

    if (a.gastos.cantidad) {
      pdf.seccion('Gastos del día', 'Los pagados en efectivo salieron de la caja.');
      pdf.tabla(
        [{ titulo: 'Categoría', ancho: 0.55 }, { titulo: 'Cantidad', ancho: 0.15, alinear: 'right' }, { titulo: 'Total (Bs)', ancho: 0.3, alinear: 'right' }],
        a.gastos.porCategoria.map((c) => [c.nombre, String(c.cantidad), miles(c.total)]),
        ['Total gastos', '', miles(a.gastos.total)],
      );
    }

    if (query.contado !== undefined) {
      const diferencia = query.contado - Math.round(Number(a.efectivoEnCaja) * 100);
      pdf.seccion('Conteo de efectivo');
      pdf.tabla(
        [{ titulo: 'Concepto', ancho: 0.7 }, { titulo: 'Monto (Bs)', ancho: 0.3, alinear: 'right' }],
        [
          ['Efectivo en sistema (con el fondo)', miles(a.efectivoEnCaja)],
          ['Efectivo contado', miles(aMonto(query.contado))],
        ],
        [diferencia === 0 ? 'Cuadra exacto' : diferencia > 0 ? 'Sobrante' : 'Faltante', miles(aMonto(Math.abs(diferencia)))],
      );
    }

    pdf.seccion('Ventas y ganancia');
    pdf.tabla(
      [{ titulo: 'Concepto', ancho: 0.7 }, { titulo: 'Monto (Bs)', ancho: 0.3, alinear: 'right' }],
      [
        [`Productos (${a.unidades} unidades)`, miles(a.productos)],
        ['Costo de los productos vendidos', a.costo === '0.00' ? '0.00' : `-${miles(a.costo)}`],
        ['Ganancia (solo productos)', miles(a.gananciaProductos)],
        ['Servicios (no cuentan en la ganancia)', miles(a.servicios)],
        ['Descuentos otorgados (ya restados)', miles(a.descuentos)],
      ],
      ['Ganancia', miles(a.ganancia)],
    );
    if (a.gastos.cantidad) {
      pdf.tabla(
        [{ titulo: 'Después de gastos', ancho: 0.7 }, { titulo: 'Monto (Bs)', ancho: 0.3, alinear: 'right' }],
        [
          ['Ganancia', miles(a.ganancia)],
          ['Gastos del día', `-${miles(a.gastos.total)}`],
        ],
        ['Ganancia neta', miles(a.gananciaNeta)],
      );
    }
    if (a.lineasSinCosto > 0) {
      pdf.parrafo(`Atención: ${a.lineasSinCosto} producto(s) vendido(s) no tienen precio de compra; la ganancia real es menor a la mostrada.`);
    }

    if (a.porServicio.length) {
      pdf.seccion('Servicios');
      pdf.tabla(
        [{ titulo: 'Servicio', ancho: 0.55 }, { titulo: 'Cantidad', ancho: 0.15, alinear: 'right' }, { titulo: 'Total (Bs)', ancho: 0.3, alinear: 'right' }],
        a.porServicio.map((s) => [s.nombre, String(s.cantidad), miles(s.total)]),
      );
    }

    if (!query.usuarioId && a.porVendedor.length) {
      pdf.seccion('Por vendedor');
      pdf.tabla(
        [
          { titulo: 'Vendedor', ancho: 0.34 },
          { titulo: 'Ventas', ancho: 0.12, alinear: 'right' },
          { titulo: 'Efectivo', ancho: 0.18, alinear: 'right' },
          { titulo: 'QR', ancho: 0.18, alinear: 'right' },
          { titulo: 'Total', ancho: 0.18, alinear: 'right' },
        ],
        a.porVendedor.map((v) => [v.nombre, String(v.ventas), miles(v.efectivo), miles(v.qr), miles(v.total)]),
      );
    }

    if (a.compras.cantidad) {
      pdf.parrafo(`Compras registradas el día: ${a.compras.cantidad} por Bs ${miles(a.compras.total)} (informativo).`);
    }

    pdf.firmas(['Entregué conforme', 'Recibí conforme']);
    return pdf.terminar();
  }
}

function miles(monto: string): string {
  const [entero, decimales] = monto.split('.');
  return `${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimales ?? '00'}`;
}
