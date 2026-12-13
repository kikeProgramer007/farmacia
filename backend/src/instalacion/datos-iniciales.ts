// Datos iniciales: permisos, servicios, configuración, cliente general y usuario administrador.
// Los usa el seed de desarrollo (npx prisma db seed) y la instalación (npm run preparar-base).
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../generated/prisma/client.js';
import { hashPassword } from '../common/password.js';
import { PERMISOS } from '../auth/permisos.js';
import type { IconoServicio } from '../servicios/iconos-servicio.js';

/** Servicios iniciales con su ícono (FontAwesome del template; lista en servicios/iconos-servicio.ts). */
const SERVICIOS: { nombre: string; icono: IconoServicio }[] = [
  { nombre: 'Consulta', icono: 'stethoscope' },
  { nombre: 'Laboratorio', icono: 'flask' },
  { nombre: 'Inyectable', icono: 'eyedropper' },
  { nombre: 'Colocación de suero', icono: 'tint' },
  { nombre: 'Nebulización', icono: 'cloud' },
  { nombre: 'Curación', icono: 'medkit' },
  { nombre: 'Retiro de puntos', icono: 'scissors' },
  { nombre: 'Retiro de uña', icono: 'scissors' },
  { nombre: 'Colocación de implante', icono: 'female' },
  { nombre: 'Retiro de implante', icono: 'female' },
  { nombre: 'Toma de presión', icono: 'heartbeat' },
  { nombre: 'Certificado médico', icono: 'file-text-o' },
  { nombre: 'Lavado de oído', icono: 'hand-paper-o' },
];

/** Datos mínimos para empezar. Se puede ejecutar varias veces: no duplica nada. */
export async function sembrarDatosIniciales(prisma: PrismaClient) {
  for (const permiso of PERMISOS) {
    await prisma.permiso.upsert({
      where: { clave: permiso.clave },
      update: { nombre: permiso.nombre },
      create: { clave: permiso.clave, nombre: permiso.nombre },
    });
  }

  // Servicios que pidió la farmacia. Precio 0 = el administrador lo define en "Servicios"
  // (mientras tanto se escribe al cobrar). Solo se crean si todavía no hay ninguno.
  if ((await prisma.servicio.count()) === 0) {
    await prisma.servicio.createMany({ data: SERVICIOS.map(({ nombre, icono }) => ({ nombre, icono, precioCentavos: 0 })) });
  }

  if ((await prisma.configuracion.count()) === 0) {
    await prisma.configuracion.create({
      data: { nombre: 'Mi Farmacia', telefono: '', email: '', direccion: '' },
    });
  }
  // Identificador de la instalación (una sola vez; en las actualizaciones se conserva).
  await prisma.configuracion.updateMany({ where: { instalacionId: '' }, data: { instalacionId: randomUUID() } });

  if ((await prisma.cliente.count()) === 0) {
    await prisma.cliente.create({ data: { nombre: 'Público general' } });
  }

  const existeAdmin = await prisma.usuario.findUnique({ where: { usuario: 'admin' } });
  if (!existeAdmin) {
    const clave = process.env.SEED_ADMIN_PASSWORD || 'CambiaEsta123';
    await prisma.usuario.create({
      data: {
        nombre: 'Administrador',
        correo: '',
        usuario: 'admin',
        claveHash: await hashPassword(clave),
        esAdmin: true,
      },
    });
    console.log('Usuario creado -> usuario: admin  (clave: la de SEED_ADMIN_PASSWORD)');
  }

  console.log('Datos iniciales listos.');
}
