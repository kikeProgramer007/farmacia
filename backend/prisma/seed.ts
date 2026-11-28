// Datos iniciales: permisos, configuración y usuario administrador.
// Se puede ejecutar varias veces sin duplicar datos.
import 'dotenv/config';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/common/password.js';

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? 'file:./farmacia.db' }),
});

const PERMISOS = [
  { clave: 'configuracion', nombre: 'Configuración' },
  { clave: 'usuarios', nombre: 'Usuarios' },
  { clave: 'clientes', nombre: 'Clientes' },
  { clave: 'productos', nombre: 'Productos' },
  { clave: 'ventas', nombre: 'Historial de ventas y reportes' },
  { clave: 'nueva_venta', nombre: 'Nueva venta' },
  { clave: 'tipos', nombre: 'Tipos' },
  { clave: 'presentacion', nombre: 'Presentación' },
  { clave: 'laboratorios', nombre: 'Laboratorios' },
];

async function main() {
  for (const permiso of PERMISOS) {
    await prisma.permiso.upsert({
      where: { clave: permiso.clave },
      update: { nombre: permiso.nombre },
      create: permiso,
    });
  }

  if ((await prisma.configuracion.count()) === 0) {
    await prisma.configuracion.create({
      data: { nombre: 'Mi Farmacia', telefono: '', email: '', direccion: '' },
    });
  }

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

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
