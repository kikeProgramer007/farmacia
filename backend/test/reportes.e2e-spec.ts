import ExcelJS from 'exceljs';
import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Reportes: hora pico, rotación, ventas por mes y vencimientos en Excel.
describe('Reportes', () => {
  let t: AppDePrueba;
  let admin: string;
  const hoy = diasDesdeHoy(0);
  const hace29 = diasDesdeHoy(-29);

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const get = (ruta: string, token = admin) => t.http().get(ruta).set('Authorization', `Bearer ${token}`);
  const vender = (loteId: number, cantidad: number) =>
    t.http().post('/api/ventas').set('Authorization', `Bearer ${admin}`).send({ items: [{ tipo: 'producto', loteId, cantidad }] }).expect(201);

  it('hora pico: agrupa por hora y por día de la semana', async () => {
    const p = await t.crearProducto({ existencia: 100 });
    await vender(p.loteId, 1);
    await vender(p.loteId, 1);
    const r = (await get(`/api/reportes/horas?desde=${hoy}&hasta=${hoy}`).expect(200)).body;
    const horaActual = new Date().getHours();
    expect(r.totalVentas).toBe(2);
    expect(r.pico).toMatchObject({ hora: horaActual, ventas: 2 });
    expect(r.matriz).toHaveLength(7);
    expect(r.matriz.flat().reduce((s: number, n: number) => s + n, 0)).toBe(2);
  });

  it('rotación: unidades por día, días de stock y compra sugerida', async () => {
    const rapido = await t.crearProducto({ existencia: 40, codigo: 'ROT-RAPIDO' });
    const lento = await t.crearProducto({ existencia: 40, codigo: 'ROT-LENTO' });
    await vender(rapido.loteId, 30); // en 30 días -> 1 por día; quedan 10 -> 10 días de stock
    await vender(lento.loteId, 3);
    const r = (await get(`/api/reportes/rotacion?desde=${hace29}&hasta=${hoy}&objetivo=30`).expect(200)).body;
    const fila = r.productos.find((p: { codigo: string }) => p.codigo === 'ROT-RAPIDO');
    expect(fila).toMatchObject({ unidades: 30, porDia: 1, stock: 10, diasStock: 10, sugerido: 20 });
    const codigos = r.productos.map((p: { codigo: string }) => p.codigo);
    expect(codigos.indexOf('ROT-RAPIDO')).toBeLessThan(codigos.indexOf('ROT-LENTO'));

    const xlsx = await get(`/api/reportes/rotacion/excel?desde=${hace29}&hasta=${hoy}`).buffer(true).expect(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
  });

  it('ventas por mes: el mes actual suma lo vendido; la ganancia solo con permiso', async () => {
    const anio = new Date().getFullYear();
    const r = (await get(`/api/reportes/mensual?anio=${anio}`).expect(200)).body;
    const mes = r.meses[new Date().getMonth()];
    expect(mes.ventas).toBeGreaterThan(0);
    expect(r.totales.total).toBe(mes.total);
    expect(mes.ganancia).toBeDefined();

    const sinArqueo = (await t.crearUsuario('reportes', ['ventas'])).token;
    const r2 = (await get(`/api/reportes/mensual?anio=${anio}`, sinArqueo).expect(200)).body;
    expect(r2.meses[new Date().getMonth()].ganancia).toBeUndefined();

    await get(`/api/reportes/mensual/pdf?anio=${anio}`).expect(200).expect('Content-Type', 'application/pdf');
  });

  it('vencimientos en Excel: vencidos en rojo y por vencer en naranja', async () => {
    await t.crearProducto({ existencia: 4, vencimiento: diasDesdeHoy(-2), codigo: 'XL-VENCIDO' });
    await t.crearProducto({ existencia: 6, vencimiento: diasDesdeHoy(20), codigo: 'XL-PORVENCER' });
    const res = await get('/api/reportes/vencimientos/excel')
      .buffer(true)
      .parse((r, cb) => {
        const partes: Buffer[] = [];
        r.on('data', (c: Buffer) => partes.push(c));
        r.on('end', () => cb(null, Buffer.concat(partes)));
      })
      .expect(200);
    const libro = new ExcelJS.Workbook();
    const datos = res.body as Buffer;
    await libro.xlsx.load(datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength) as ArrayBuffer);
    const hoja = libro.getWorksheet('Vencimientos')!;
    const filas: Record<string, { estado: string; color?: string }> = {};
    hoja.eachRow((fila, n) => {
      if (n > 3) filas[String(fila.getCell(1).value)] = { estado: String(fila.getCell(8).value), color: (fila.getCell(1).fill as ExcelJS.FillPattern)?.fgColor?.argb };
    });
    expect(filas['XL-VENCIDO']).toEqual({ estado: 'VENCIDO', color: 'FFF8D7DA' });
    expect(filas['XL-PORVENCER']).toEqual({ estado: 'Por vencer', color: 'FFFDEBD9' });
    expect(libro.getWorksheet('Agotados y stock bajo')).toBeDefined();
  });
});
