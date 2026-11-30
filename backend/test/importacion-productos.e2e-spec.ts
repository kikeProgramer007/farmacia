import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

describe('Importar productos desde Excel', () => {
  let t: AppDePrueba;
  let admin: string;
  let existente: { id: number; loteId: number };

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    existente = await t.crearProducto({ existencia: 0, codigo: 'EXIST-1', precio: 1000 });
  });
  afterAll(() => t.cerrar());

  const auth = () => ({ Authorization: `Bearer ${admin}` });
  const descargar = async (url: string) =>
    (await t.http().get(url).set({ Authorization: `Bearer ${admin}` }).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (p: Buffer) => partes.push(p));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200)).body as Buffer;

  /** Toma la plantilla del sistema, borra el ejemplo y escribe las filas dadas. */
  async function archivo(filas: (string | number | Date | null)[][]) {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await descargar('/api/productos/importar/plantilla')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Productos')!;
    hoja.spliceRows(2, 1);
    filas.forEach((f, i) => (hoja.getRow(i + 2).values = f));
    return Buffer.from(await libro.xlsx.writeBuffer());
  }
  const subir = (ruta: string, datos: Buffer) =>
    t.http().post(ruta).set({ ...auth(), 'Content-Type': 'application/octet-stream' }).send(datos);

  it('la plantilla trae los títulos, un ejemplo e instrucciones', async () => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await descargar('/api/productos/importar/plantilla')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Productos')!;
    expect(hoja.getRow(1).getCell(1).value).toBe('Código *');
    expect(hoja.getRow(2).getCell(2).text).toContain('EJEMPLO');
    expect(libro.getWorksheet('Instrucciones')).toBeTruthy();
    // Con los productos actuales, para actualizarlos
    const con = new ExcelJS.Workbook();
    await con.xlsx.load((await descargar('/api/productos/importar/plantilla?productos=1')) as unknown as ArrayBuffer);
    expect(con.getWorksheet('Productos')!.getRow(2).getCell(1).value).toBe('EXIST-1');
  });

  it('revisa sin guardar: crea, actualiza, errores y catálogos nuevos', async () => {
    const xlsx = await archivo([
      ['NUEVO-1', 'Ibuprofeno 400 mg', 'Antiinflamatorio Nuevo', 'Caja', 'Lab Importado', 12.5, 3, 20, 0.8, 5, 'L-1', new Date(Date.UTC(2030, 5, 30)), 8],
      ['EXIST-1', '', '', '', '', 15, null, null, null, null, null, null, null],
      ['MAL-1', 'Sin precio', 'Analgésico', 'Caja', 'X', null],
      ['NUEVO-1', 'Repetido', 'A', 'B', 'C', 1],
      [7791234567890, 'Código numérico', 'Antiinflamatorio nuevo', 'Caja', 'Lab Importado', '3,50', null, 1, 2],
    ]);
    const r = (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    expect(r.resumen).toMatchObject({ total: 5, crear: 1, actualizar: 1, error: 3, lotes: 1 });
    expect(r.catalogosNuevos.tipos).toEqual(['Antiinflamatorio Nuevo']);
    expect(r.catalogosNuevos.laboratorios).toEqual(['Lab Importado']);
    const fila = (n: number) => r.filas.find((f: { fila: number }) => f.fila === n);
    expect(fila(2)).toMatchObject({ accion: 'crear', stock: { cantidad: 5, lote: 'L-1', vencimiento: '2030-06-30', costo: '8.00' } });
    expect(fila(3)).toMatchObject({ accion: 'actualizar', cambios: ['Precio 10.00 → 15.00'] });
    expect(fila(4).errores).toContain('Falta Precio venta (Bs)');
    expect(fila(5).errores[0]).toContain('Código repetido');
    expect(fila(6).codigo).toBe('7791234567890');
    expect(fila(6).errores[0]).toContain('unidades por envase deben ser más de 1');
    // No guardó nada
    expect((await t.http().get('/api/productos?q=NUEVO-1').set(auth()).expect(200)).body.total).toBe(0);
  });

  it('importa las filas válidas, crea el lote inicial y no lo duplica al reimportar', async () => {
    const xlsx = await archivo([
      ['NUEVO-1', 'Ibuprofeno 400 mg', 'Antiinflamatorio Nuevo', 'Caja', 'Lab Importado', 12.5, 3, 20, 0.8, 5, 'L-1', '30/06/2030', 8],
      ['EXIST-1', '', '', '', '', 15],
      ['MAL-1', 'Sin precio', 'Analgésico', 'Caja', 'X', null],
    ]);
    const r = (await subir('/api/productos/importar', xlsx).expect(200)).body;
    expect(r).toMatchObject({ creados: 1, actualizados: 1, omitidos: 1, lotes: 1 });
    const { datos } = (await t.http().get('/api/productos?q=NUEVO-1').set(auth()).expect(200)).body;
    expect(datos[0]).toMatchObject({ descripcion: 'Ibuprofeno 400 mg', precio: '12.50', existencia: 100, unidadesPorEnvase: 20, precioUnidad: '0.80' });
    const lotes = (await t.http().get(`/api/productos/${datos[0].id}/lotes`).set(auth()).expect(200)).body;
    expect(lotes).toHaveLength(1);
    expect((await t.http().get(`/api/productos/${existente.id}`).set(auth()).expect(200)).body.precio).toBe('15.00');

    // Mismo archivo otra vez: el lote L-1 ya existe, no suma stock; el resto queda sin cambios.
    const otra = (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    expect(otra.resumen).toMatchObject({ crear: 0, actualizar: 0, sin_cambios: 2, error: 1, lotes: 0 });
    expect(otra.filas[0].avisos[0]).toContain('ya está cargado');
    await subir('/api/productos/importar', xlsx).expect(400);
  });

  it('rechaza archivos que no son Excel y pide el permiso de productos', async () => {
    const r = await subir('/api/productos/importar/revisar', Buffer.from('hola,mundo')).expect(400);
    expect(r.body.message).toContain('.xlsx');
    const vendedor = (await t.crearUsuario('vend-imp', ['nueva_venta'])).token;
    await t.http().get('/api/productos/importar/plantilla').set({ Authorization: `Bearer ${vendedor}` }).expect(403);
  });
});
