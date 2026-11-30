import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import { aMonto } from '../common/dinero.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import type { AbrirTurnoDto, CerrarTurnoDto } from './caja.schemas.js';
import { esDeDiaAnterior } from './control-caja.js';

/** Cada cuánto se revisan las cajas abiertas por mucho tiempo, y cada cuánto se repite el aviso. */
const REVISAR_CADA = 10 * 60_000;
const REPETIR_AVISO = 24 * 3_600_000;

/**
 * Turnos de caja: cada vendedor abre su caja con un fondo de cambio, vende, y al final
 * cuenta el efectivo. Esperado = fondo + efectivo cobrado (sin ventas anuladas) + otros ingresos en efectivo
 * − gastos pagados con efectivo de la caja.
 */
@Injectable()
export class TurnosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Caja');
  private reloj?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificaciones: NotificacionesService,
  ) {}

  onModuleInit() {
    this.reloj = setInterval(() => void this.avisarCajasAbiertas(), REVISAR_CADA);
    this.reloj.unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  /**
   * Avisa al administrador (y a quien tiene permiso de arqueo) las cajas que llevan abiertas
   * más de las horas configuradas. El aviso se repite cada 24 h mientras siga abierta.
   */
  async avisarCajasAbiertas(ahora = new Date()) {
    try {
      const config = await this.prisma.configuracion.findFirst({ where: { activo: true }, orderBy: { id: 'asc' }, select: { horasAvisoCaja: true } });
      const horas = config?.horasAvisoCaja ?? 12;
      const turnos = await this.prisma.cajaTurno.findMany({
        where: {
          cerradaEn: null,
          abiertaEn: { lt: new Date(ahora.getTime() - horas * 3_600_000) },
          OR: [{ avisoAbiertaEn: null }, { avisoAbiertaEn: { lt: new Date(ahora.getTime() - REPETIR_AVISO) } }],
        },
        include: { usuario: { select: { nombre: true } } },
      });
      for (const t of turnos) {
        const abierta = Math.floor((ahora.getTime() - t.abiertaEn.getTime()) / 3_600_000);
        const tiempo = abierta >= 48 ? `${Math.floor(abierta / 24)} días` : `${abierta} horas`;
        await this.notificaciones.sistema({
          categoria: 'caja',
          titulo: `La caja de ${t.usuario.nombre} lleva ${tiempo} abierta`,
          mensaje: `Se abrió el ${t.abiertaEn.toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' })}. Pídele que la cierre contando el efectivo.`,
          enlace: '/caja/arqueo',
          permiso: 'arqueo',
        });
        await this.prisma.cajaTurno.update({ where: { id: t.id }, data: { avisoAbiertaEn: ahora } });
      }
      return turnos.length;
    } catch (error) {
      this.logger.error('No se pudieron revisar las cajas abiertas', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }

  /** Turno abierto del usuario con sus números al momento, o null. */
  async actual(usuario: UsuarioSesion) {
    const turno = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null }, include: { usuario: { select: { nombre: true } } } });
    return turno ? this.conResumen(turno) : null;
  }

  async abrir(usuario: UsuarioSesion, dto: AbrirTurnoDto) {
    const abierto = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null } });
    if (abierto) throw new ConflictException('Ya tienes la caja abierta.');
    const turno = await this.prisma.cajaTurno.create({
      data: { usuarioId: usuario.id, montoInicialCentavos: dto.montoInicial },
      include: { usuario: { select: { nombre: true } } },
    });
    return this.conResumen(turno);
  }

  async cerrar(usuario: UsuarioSesion, dto: CerrarTurnoDto) {
    const turno = await this.prisma.cajaTurno.findFirst({ where: { usuarioId: usuario.id, cerradaEn: null } });
    if (!turno) throw new ConflictException('No tienes una caja abierta.');
    const { efectivo, gastosEfectivo, ingresosEfectivo } = await this.totales(turno.id);
    const esperado = turno.montoInicialCentavos + efectivo + ingresosEfectivo - gastosEfectivo;
    // Solo cierra si sigue abierta (evita doble cierre desde dos pestañas).
    const { count } = await this.prisma.cajaTurno.updateMany({
      where: { id: turno.id, cerradaEn: null },
      data: {
        cerradaEn: new Date(),
        esperadoCentavos: esperado,
        contadoCentavos: dto.contado,
        diferenciaCentavos: dto.contado - esperado,
        observacion: dto.observacion,
      },
    });
    if (count === 0) throw new ConflictException('La caja ya fue cerrada.');
    const diferencia = dto.contado - esperado;
    if (diferencia !== 0) {
      void this.notificaciones.sistema({
        categoria: 'caja',
        titulo: `Caja de ${usuario.nombre} cerrada con ${diferencia > 0 ? 'sobrante' : 'faltante'} de Bs ${aMonto(Math.abs(diferencia))}`,
        mensaje: `Esperado Bs ${aMonto(esperado)}, contado Bs ${aMonto(dto.contado)}.${dto.observacion ? ` Observación: ${dto.observacion}` : ''}`,
        enlace: '/caja/arqueo',
        permiso: 'arqueo',
        creadoPor: usuario,
      });
    }
    return this.obtener(turno.id, usuario);
  }

  /** Turnos abiertos ese día (todos los vendedores), para el administrador. */
  async delDia(fecha: string) {
    const [a, m, d] = fecha.split('-').map(Number);
    const turnos = await this.prisma.cajaTurno.findMany({
      where: { abiertaEn: { gte: new Date(a, m - 1, d), lt: new Date(a, m - 1, d + 1) } },
      include: { usuario: { select: { nombre: true } } },
      orderBy: { id: 'asc' },
    });
    return Promise.all(turnos.map((t) => this.conResumen(t)));
  }

  /** Un turno: lo ve su dueño, o quien tiene el permiso de arqueo. */
  async obtener(id: number, usuario: UsuarioSesion) {
    const turno = await this.prisma.cajaTurno.findUnique({ where: { id }, include: { usuario: { select: { nombre: true } } } });
    if (!turno) throw new NotFoundException('Turno no encontrado');
    if (turno.usuarioId !== usuario.id && !usuario.esAdmin && !usuario.permisos.includes('arqueo')) {
      throw new ForbiddenException('No puedes ver la caja de otro usuario.');
    }
    return this.conResumen(turno);
  }

  /**
   * Movimientos de un turno para el ticket de caja: ingresos (fondo, ventas, otros ingresos),
   * egresos (gastos) y el saldo, separados en efectivo y QR.
   */
  async movimientos(id: number, usuario: UsuarioSesion) {
    const turno = await this.obtener(id, usuario);
    const metodos = (filas: { metodo: string; _sum: { montoCentavos: number | null } }[]) => {
      const de = (m: string) => filas.find((f) => f.metodo === m)?._sum.montoCentavos ?? 0;
      return { efectivo: de('efectivo'), qr: de('qr') };
    };
    const [gastos, ingresos, descuentos, ultima] = await Promise.all([
      this.prisma.gasto.groupBy({ by: ['metodo'], where: { turnoId: id, anulado: false }, _sum: { montoCentavos: true }, orderBy: { metodo: 'asc' } }),
      this.prisma.otroIngreso.groupBy({ by: ['metodo'], where: { turnoId: id, anulado: false }, _sum: { montoCentavos: true }, orderBy: { metodo: 'asc' } }),
      this.prisma.detalleVenta.aggregate({ where: { venta: { turnoId: id, anulada: false, activo: true } }, _sum: { descuentoCentavos: true } }),
      this.prisma.venta.findFirst({ where: { turnoId: id }, orderBy: { id: 'desc' }, select: { id: true } }),
    ]);
    const c = (m: string) => Math.round(Number(m) * 100);
    const g = metodos(gastos);
    const i = metodos(ingresos);
    const fondo = c(turno.montoInicial);
    const ventasEfectivo = c(turno.efectivo);
    const ventasQr = c(turno.qr);
    const totalIngresos = fondo + ventasEfectivo + ventasQr + i.efectivo + i.qr;
    const totalEgresos = g.efectivo + g.qr;
    const efectivoSistema = fondo + ventasEfectivo + i.efectivo - g.efectivo;
    return {
      turno,
      ultimoTicket: ultima?.id ?? null,
      ingresos: {
        total: aMonto(totalIngresos),
        fondo: aMonto(fondo),
        ventas: { total: aMonto(ventasEfectivo + ventasQr), efectivo: aMonto(ventasEfectivo), qr: aMonto(ventasQr) },
        otros: { total: aMonto(i.efectivo + i.qr), efectivo: aMonto(i.efectivo), qr: aMonto(i.qr) },
        descuentos: aMonto(descuentos._sum.descuentoCentavos ?? 0),
      },
      egresos: {
        total: aMonto(totalEgresos),
        gastos: { total: aMonto(totalEgresos), efectivo: aMonto(g.efectivo), qr: aMonto(g.qr) },
      },
      saldo: {
        total: aMonto(totalIngresos - totalEgresos),
        efectivo: aMonto(efectivoSistema),
        cuentas: aMonto(ventasQr + i.qr - g.qr),
      },
    };
  }

  private async totales(turnoId: number) {
    const [validas, anuladas, gastos, ingresos] = await Promise.all([
      this.prisma.venta.aggregate({
        where: { turnoId, anulada: false, activo: true },
        _count: true,
        _sum: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
      }),
      this.prisma.venta.aggregate({ where: { turnoId, anulada: true }, _count: true, _sum: { totalCentavos: true } }),
      this.prisma.gasto.aggregate({ where: { turnoId, anulado: false, metodo: 'efectivo' }, _count: true, _sum: { montoCentavos: true } }),
      this.prisma.otroIngreso.aggregate({ where: { turnoId, anulado: false, metodo: 'efectivo' }, _count: true, _sum: { montoCentavos: true } }),
    ]);
    return {
      ventas: validas._count,
      total: validas._sum.totalCentavos ?? 0,
      efectivo: validas._sum.pagoEfectivoCentavos ?? 0,
      qr: validas._sum.pagoQrCentavos ?? 0,
      anuladas: anuladas._count,
      totalAnulado: anuladas._sum.totalCentavos ?? 0,
      gastos: gastos._count,
      gastosEfectivo: gastos._sum.montoCentavos ?? 0,
      ingresos: ingresos._count,
      ingresosEfectivo: ingresos._sum.montoCentavos ?? 0,
    };
  }

  private async conResumen(t: {
    id: number;
    usuarioId: number;
    abiertaEn: Date;
    cerradaEn: Date | null;
    montoInicialCentavos: number;
    esperadoCentavos: number | null;
    contadoCentavos: number | null;
    diferenciaCentavos: number | null;
    observacion: string;
    usuario: { nombre: string };
  }) {
    const x = await this.totales(t.id);
    // Abierta: el esperado se calcula al momento. Cerrada: el que quedó guardado al cerrar.
    const esperado = t.esperadoCentavos ?? t.montoInicialCentavos + x.efectivo + x.ingresosEfectivo - x.gastosEfectivo;
    return {
      id: t.id,
      usuario: { id: t.usuarioId, nombre: t.usuario.nombre },
      abiertaEn: t.abiertaEn.toISOString(),
      cerradaEn: t.cerradaEn?.toISOString() ?? null,
      abierta: t.cerradaEn === null,
      // Sigue abierta desde un día anterior (se debía cerrar ese día)
      deDiaAnterior: t.cerradaEn === null && esDeDiaAnterior(t.abiertaEn),
      montoInicial: aMonto(t.montoInicialCentavos),
      ventas: x.ventas,
      total: aMonto(x.total),
      efectivo: aMonto(x.efectivo),
      qr: aMonto(x.qr),
      anuladas: { cantidad: x.anuladas, total: aMonto(x.totalAnulado) },
      // Gastos pagados con efectivo de esta caja (restan del esperado)
      gastos: { cantidad: x.gastos, total: aMonto(x.gastosEfectivo) },
      // Otros ingresos recibidos en efectivo en esta caja (suman al esperado)
      otrosIngresos: { cantidad: x.ingresos, total: aMonto(x.ingresosEfectivo) },
      esperado: aMonto(esperado),
      contado: t.contadoCentavos === null ? null : aMonto(t.contadoCentavos),
      diferencia: t.diferenciaCentavos === null ? null : aMonto(t.diferenciaCentavos),
      observacion: t.observacion,
    };
  }
}
