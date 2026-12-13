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
      ['NUEVO-1', 'Ibuprofeno 400 mg', 'Antiinflamatorio Nuevo', 'Caja', 'Lab Importado', 0.4, 0.8, 3, 'Blister', 20, 12.5, 100],
      ['EXIST-1', '', '', '', '', '', 15],
      ['MAL-1', 'Sin precio', 'Analgésico', 'Caja', 'X', '', null],
      ['NUEVO-1', 'Repetido', 'A', 'B', 'C', '', 1],
      [7791234567890, 'Código numérico', 'Antiinflamatorio nuevo', 'Caja', 'Lab Importado', '', '3,50', '', '', '', 2],
      ['MAL-2', 'Empaque raro', 'Analgésico', 'Caja', 'X', '', 1, '', 'Caja', 10, 5],
    ]);
    const r = (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    expect(r.resumen).toMatchObject({ total: 6, crear: 1, actualizar: 1, error: 4, conStock: 1 });
    expect(r.catalogosNuevos.tipos).toEqual(['Antiinflamatorio Nuevo']);
    expect(r.catalogosNuevos.laboratorios).toEqual(['Lab Importado']);
    const fila = (n: number) => r.filas.find((f: { fila: number }) => f.fila === n);
    expect(fila(2)).toMatchObject({ accion: 'crear', stock: { cantidad: 100, costo: '0.40' } });
    expect(fila(3)).toMatchObject({ accion: 'actualizar', cambios: ['Precio 10.00 → 15.00'] });
    expect(fila(4).errores).toContain('Falta Precio venta (Bs)');
    expect(fila(5).errores[0]).toContain('Código repetido');
    expect(fila(6).codigo).toBe('7791234567890');
    expect(fila(6).errores[0]).toContain('unidades del empaque deben ser más de 1');
    expect(fila(7).errores[0]).toContain('Empaque no válido: "Caja"');
    // No guardó nada
    expect((await t.http().get('/api/productos?q=NUEVO-1').set(auth()).expect(200)).body.total).toBe(0);
  });

  it('importa las filas válidas y suma el stock inicial', async () => {
    const xlsx = await archivo([
      ['NUEVO-1', 'Ibuprofeno 400 mg', 'Antiinflamatorio Nuevo', 'Caja', 'Lab Importado', 0.4, 0.8, 3, 'Blíster', 20, 12.5, 100],
      ['EXIST-1', '', '', '', '', '', 15],
      ['MAL-1', 'Sin precio', 'Analgésico', 'Caja', 'X', '', null],
    ]);
    const r = (await subir('/api/productos/importar', xlsx).expect(200)).body;
    expect(r).toMatchObject({ creados: 1, actualizados: 1, omitidos: 1, lotes: 1 });
    const { datos } = (await t.http().get('/api/productos?q=NUEVO-1').set(auth()).expect(200)).body;
    expect(datos[0]).toMatchObject({ descripcion: 'Ibuprofeno 400 mg', precio: '0.80', precioTira: '12.50', existencia: 100, unidadesPorTira: 20, empaque: 'BLISTER' });
    expect((await t.http().get(`/api/productos/${existente.id}`).set(auth()).expect(200)).body.precio).toBe('15.00');
    // El stock de la carga inicial queda en un lote (con su costo), no "suelto".
    const lotes = await t.prisma.lote.findMany({ where: { productoId: datos[0].id } });
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toMatchObject({ existencia: 100, costoCentavos: 40 });
  });

  it('con compras o ventas registradas ya no importa stock: lo ignora con aviso y actualiza lo demás', async () => {
    const usuario = await t.prisma.usuario.findFirstOrThrow({ where: { usuario: 'admin' } });
    await t.prisma.compra.create({ data: { usuarioId: usuario.id, documento: '', observacion: '', totalCentavos: 0 } });
    const xlsx = await archivo([['EXIST-1', '', '', '', '', '', 16, '', '', '', '', 50]]);
    const r = (await subir('/api/productos/importar/revisar', xlsx).expect(200)).body;
    expect(r.cargaInicial).toBe(false);
    expect(r.resumen.conStock).toBe(0);
    expect(r.filas[0].stock).toBeNull();
    expect(r.filas[0].avisos[0]).toContain('solo se importa en la carga inicial');
    const antes = await t.stock(existente.id);
    await subir('/api/productos/importar', xlsx).expect(200);
    expect(await t.stock(existente.id)).toBe(antes);
    expect((await t.http().get(`/api/productos/${existente.id}`).set(auth()).expect(200)).body.precio).toBe('16.00');
  });

  it('rechaza archivos que no son Excel y pide el permiso de productos', async () => {
    const r = await subir('/api/productos/importar/revisar', Buffer.from('hola,mundo')).expect(400);
    expect(r.body.message).toContain('.xlsx');
    const vendedor = (await t.crearUsuario('vend-imp', ['nueva_venta'])).token;
    await t.http().get('/api/productos/importar/plantilla').set({ Authorization: `Bearer ${vendedor}` }).expect(403);
  });
});
