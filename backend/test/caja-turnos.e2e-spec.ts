import { crearAppDePrueba, CLAVE_ADMIN, type AppDePrueba } from './utils/app-de-prueba.js';

// Venta fraccionada (caja vs. unidad suelta) y turnos de caja (apertura y cierre).
describe('Venta fraccionada y turnos de caja', () => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });
  const vender = (items: object[], token = admin, extra: object = {}) => t.http().post('/api/ventas').set(auth(token)).send({ items, ...extra });

  describe('venta fraccionada', () => {
    let productoId: number;
    let loteId: number;

    beforeAll(async () => {
      // Caja de 10 tabletas: Bs 10.00 la caja, Bs 1.20 la tableta; 5 cajas a Bs 6.00 cada una
      const r = await t.http().post('/api/productos').set(auth()).send({
        codigo: 'FRAC-1', descripcion: 'Paracetamol 500', precio: '10.00', unidadesPorEnvase: 10, precioUnidad: '1.20',
        ...t.catalogo, stockInicial: { cantidad: 5, costo: '6.00', vencimiento: null },
      }).expect(201);
      productoId = r.body.id;
      expect(r.body).toMatchObject({ existencia: 50, unidadesPorEnvase: 10, precioUnidad: '1.20' });
      const lotes = (await t.http().get(`/api/productos/${productoId}/lotes`).set(auth()).expect(200)).body;
      loteId = lotes[0].id;
      expect(lotes[0]).toMatchObject({ existencia: 50, costo: '0.60' }); // costo por unidad
    });

    it('vende cajas y tabletas sueltas del mismo lote con su precio y costo', async () => {
      const r = await vender([
        { tipo: 'producto', loteId, cantidad: 2 },
        { tipo: 'producto', loteId, cantidad: 3, fraccion: true, precioEsperado: '1.20' },
      ]).expect(201);
      expect(r.body.total).toBe('23.60'); // 2 × 10.00 + 3 × 1.20
      expect(r.body.detalles.map((d: { descripcion: string; fraccion: boolean }) => [d.fraccion, d.descripcion])).toEqual([
        [false, expect.stringContaining('Paracetamol 500')],
        [true, 'Paracetamol 500 (unidad suelta)'],
      ]);
      expect(await t.stock(productoId)).toBe(27); // 50 − 20 − 3

      // Ganancia: cajas 20.00 − 2×6.00 = 8.00; sueltas 3.60 − 3×0.60 = 1.80
      const hoy = new Date().toLocaleDateString('en-CA');
      const a = (await t.http().get(`/api/caja/arqueo?fecha=${hoy}`).set(auth()).expect(200)).body;
      expect(a).toMatchObject({ unidades: 23, costo: '13.80', gananciaProductos: '9.80' });

      // Anular devuelve las 23 unidades
      await t.http().post(`/api/ventas/${r.body.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Prueba de anulación' }).expect(200);
      expect(await t.stock(productoId)).toBe(50);
    });

    it('no deja vender más cajas de las que alcanzan en unidades', async () => {
      const r = await vender([{ tipo: 'producto', loteId, cantidad: 6 }]).expect(409); // 60 > 50
      expect(r.body.message).toContain('quedan 50 unidades');
    });

    it('un producto sin precio por unidad no se vende suelto', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await vender([{ tipo: 'producto', loteId: p.loteId, cantidad: 1, fraccion: true }]).expect(400);
    });

    it('la compra se carga por caja y el lote queda en unidades', async () => {
      const c = await t.http().post('/api/compras').set(auth()).send({ items: [{ productoId, cantidad: 3, costo: '5.50', vencimiento: null }] }).expect(201);
      expect(c.body.total).toBe('16.50');
      expect(c.body.items[0]).toMatchObject({ cantidad: 3, unidades: 30, costo: '5.50' });
      expect(await t.stock(productoId)).toBe(80);
    });

    it('pasar un producto con stock de "1 por envase" a 10 convierte sus lotes a unidades', async () => {
      const p = await t.crearProducto({ existencia: 4, costo: 1000 }); // 4 cajas a Bs 10.00
      const prod = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      await t.http().patch(`/api/productos/${p.id}`).set(auth()).send({
        codigo: prod.codigo, descripcion: prod.descripcion, precio: prod.precio, stockMinimo: 10,
        unidadesPorEnvase: 10, precioUnidad: '1.50', ...t.catalogo,
      }).expect(200);
      expect(await t.stock(p.id)).toBe(40);
      const lotes = (await t.http().get(`/api/productos/${p.id}/lotes`).set(auth()).expect(200)).body;
      expect(lotes[0]).toMatchObject({ existencia: 40, costo: '1.00' });
    });

    it('precio por unidad sin unidades por envase: error de validación', async () => {
      await t.http().post('/api/productos').set(auth()).send({ codigo: 'FRAC-X', descripcion: 'X', precio: '5', precioUnidad: '1', ...t.catalogo }).expect(400);
    });
  });

  describe('turnos de caja', () => {
    it('sin caja abierta no se puede vender', async () => {
      const u = await t.crearUsuario('sincaja', ['nueva_venta']);
      await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '0' }).expect(200);
      const p = await t.crearProducto({ existencia: 5 });
      const r = await vender([{ tipo: 'producto', loteId: p.loteId, cantidad: 1 }], u.token).expect(409);
      expect(r.body).toMatchObject({ codigo: 'CAJA_CERRADA' });
    });

    it('abre con fondo, vende, cierra y guarda esperado, contado y diferencia', async () => {
      const u = await t.crearUsuario('cajera', ['nueva_venta']);
      // crearUsuario ya abrió la caja con 0: se cierra y se abre con Bs 100 de fondo
      await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '0' }).expect(200);
      await t.http().post('/api/caja/turno/abrir').set(auth(u.token)).send({ montoInicial: '100' }).expect(201);
      await t.http().post('/api/caja/turno/abrir').set(auth(u.token)).send({ montoInicial: '100' }).expect(409);

      const p = await t.crearProducto({ existencia: 20, precio: 1000 });
      await vender([{ tipo: 'producto', loteId: p.loteId, cantidad: 3 }], u.token).expect(201); // 30 efectivo
      await vender([{ tipo: 'producto', loteId: p.loteId, cantidad: 2 }], u.token, { pago: { metodo: 'qr' } }).expect(201); // 20 QR
      const anulada = (await vender([{ tipo: 'producto', loteId: p.loteId, cantidad: 1 }], u.token).expect(201)).body;
      await t.http().post(`/api/ventas/${anulada.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Error del cajero' }).expect(200);

      const actual = (await t.http().get('/api/caja/turno').set(auth(u.token)).expect(200)).body;
      expect(actual).toMatchObject({ abierta: true, montoInicial: '100.00', ventas: 2, efectivo: '30.00', qr: '20.00', esperado: '130.00', anuladas: { cantidad: 1 } });

      const mias = (await t.http().get('/api/ventas/mias').set(auth(u.token)).expect(200)).body;
      expect(mias).toHaveLength(3);

      const cierre = (await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '125.50', observacion: 'Faltó cambio' }).expect(200)).body;
      expect(cierre).toMatchObject({ abierta: false, esperado: '130.00', contado: '125.50', diferencia: '-4.50' });
      await t.http().get('/api/caja/turno').set(auth(u.token)).expect(200).expect((r) => expect(r.body).toEqual({}));
      await t.http().post('/api/caja/turno/cerrar').set(auth(u.token)).send({ contado: '1' }).expect(409);

      // El administrador ve los cierres del día y el PDF
      const hoy = new Date().toLocaleDateString('en-CA');
      const turnos = (await t.http().get(`/api/caja/turnos?fecha=${hoy}`).set(auth()).expect(200)).body;
      expect(turnos.find((x: { id: number }) => x.id === cierre.id)).toMatchObject({ diferencia: '-4.50', usuario: { nombre: 'cajera' } });
      await t.http().get(`/api/caja/turnos/${cierre.id}/pdf`).set(auth()).expect(200).expect('Content-Type', 'application/pdf');

      // Otro vendedor no puede ver la caja de la cajera
      const otro = await t.crearUsuario('otro', ['nueva_venta']);
      await t.http().get(`/api/caja/turnos/${cierre.id}/pdf`).set(auth(otro.token)).expect(403);
      await t.http().get(`/api/caja/turnos?fecha=${hoy}`).set(auth(otro.token)).expect(403);
    });
  });
});
