import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import { aMonto } from '../common/dinero.js';
import type { UsuarioSesion } from '../auth/auth.types.js';
import type { AbrirTurnoDto, CerrarTurnoDto } from './caja.schemas.js';

/**
 * Turnos de caja: cada vendedor abre su caja con un fondo de cambio, vende, y al final
 * cuenta el efectivo. Esperado = fondo + efectivo cobrado (sin ventas anuladas).
 */
@Injectable()
export class TurnosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificaciones: NotificacionesService,
  ) {}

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
    const { efectivo } = await this.totales(turno.id);
    const esperado = turno.montoInicialCentavos + efectivo;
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

  private async totales(turnoId: number) {
    const [validas, anuladas] = await Promise.all([
      this.prisma.venta.aggregate({
        where: { turnoId, anulada: false, activo: true },
        _count: true,
        _sum: { totalCentavos: true, pagoEfectivoCentavos: true, pagoQrCentavos: true },
      }),
      this.prisma.venta.aggregate({ where: { turnoId, anulada: true }, _count: true, _sum: { totalCentavos: true } }),
    ]);
    return {
      ventas: validas._count,
      total: validas._sum.totalCentavos ?? 0,
      efectivo: validas._sum.pagoEfectivoCentavos ?? 0,
      qr: validas._sum.pagoQrCentavos ?? 0,
      anuladas: anuladas._count,
      totalAnulado: anuladas._sum.totalCentavos ?? 0,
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
    const esperado = t.esperadoCentavos ?? t.montoInicialCentavos + x.efectivo;
    return {
      id: t.id,
      usuario: { id: t.usuarioId, nombre: t.usuario.nombre },
      abiertaEn: t.abiertaEn.toISOString(),
      cerradaEn: t.cerradaEn?.toISOString() ?? null,
      abierta: t.cerradaEn === null,
      montoInicial: aMonto(t.montoInicialCentavos),
      ventas: x.ventas,
      total: aMonto(x.total),
      efectivo: aMonto(x.efectivo),
      qr: aMonto(x.qr),
      anuladas: { cantidad: x.anuladas, total: aMonto(x.totalAnulado) },
      esperado: aMonto(esperado),
      contado: t.contadoCentavos === null ? null : aMonto(t.contadoCentavos),
      diferencia: t.diferenciaCentavos === null ? null : aMonto(t.diferenciaCentavos),
      observacion: t.observacion,
    };
  }
}
