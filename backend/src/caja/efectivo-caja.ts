import type { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

/** Efectivo que hay en una caja abierta: fondo + efectivo cobrado + otros ingresos en efectivo − gastos en efectivo. */
export async function efectivoEnCaja(prisma: PrismaService | Prisma.TransactionClient, turno: { id: number; montoInicialCentavos: number }) {
  const [ventas, gastos, ingresos] = await Promise.all([
    prisma.venta.aggregate({ where: { turnoId: turno.id, anulada: false, activo: true }, _sum: { pagoEfectivoCentavos: true } }),
    prisma.gasto.aggregate({ where: { turnoId: turno.id, anulado: false, metodo: 'efectivo' }, _sum: { montoCentavos: true } }),
    prisma.otroIngreso.aggregate({ where: { turnoId: turno.id, anulado: false, metodo: 'efectivo' }, _sum: { montoCentavos: true } }),
  ]);
  return turno.montoInicialCentavos + (ventas._sum.pagoEfectivoCentavos ?? 0) + (ingresos._sum.montoCentavos ?? 0) - (gastos._sum.montoCentavos ?? 0);
}
