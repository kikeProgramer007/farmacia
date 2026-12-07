import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Compras, ajustes de stock y alertas de inventario.
describe('Inventario: compras y alertas', () => {
  let t: AppDePrueba;
  let admin: string;

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
    proveedorId = (await t.http().post('/api/proveedores').set('Authorization', `Bearer ${admin}`).send({ nombre: 'Droguería Inti', nit: '1020304' }).expect(201)).body.id;
  });
  afterAll(() => t.cerrar());

  let proveedorId: number;
  const comprar = (items: object[], token = admin, extra: object = {}) =>
    t.http().post('/api/compras').set('Authorization', `Bearer ${token}`).send({ proveedorId, documento: 'F-123', items, ...extra });
  const auth = (token = admin) => ({ Authorization: `Bearer ${token}` });

  describe('compras', () => {
    it('cada línea suma unidades al stock y guarda el costo', async () => {
      const p = await t.crearProducto({ existencia: 5, precio: 1000 });
      const res = await comprar([{ productoId: p.id, cantidad: 100, costo: '6.50' }]).expect(201);

      expect(res.body.total).toBe('650.00');
      expect(res.body.items[0]).toMatchObject({ cantidad: 100, costo: '6.50' });
      expect(await t.stock(p.id)).toBe(105);
      const producto = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      expect(producto.precioCompra).toBe('6.50');
    });

    it('puede actualizar el precio de venta del producto', async () => {
      const p = await t.crearProducto({ existencia: 0, precio: 1000 });
      await comprar([{ productoId: p.id, cantidad: 10, costo: '9', precioVenta: '14.50' }]).expect(201);
      const producto = (await t.http().get(`/api/productos/${p.id}`).set(auth()).expect(200)).body;
      expect(producto.precio).toBe('14.50');
      expect(producto.existencia).toBe(10);
    });

    it('un vendedor con permiso "compras" registra una compra de emergencia, pero no la puede anular', async () => {
      const vendedor = (await t.crearUsuario('vendedor', ['nueva_venta', 'compras'])).token;
      const p = await t.crearProducto({ existencia: 0 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 3, costo: '5' }], vendedor).expect(201)).body;
      expect(compra.usuario.nombre).toBe('vendedor');
      await t.http().post(`/api/compras/${compra.id}/anular`).set(auth(vendedor)).send({ tipo: 'Otro', descripcion: 'Me equivoqué' }).expect(403);
    });

    it('el administrador anula una compra intacta: el stock vuelve atrás', async () => {
      const p = await t.crearProducto({ existencia: 5 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 20, costo: '5' }]).expect(201)).body;
      expect(await t.stock(p.id)).toBe(25);
      await t.http().post(`/api/compras/${compra.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Cargada dos veces' }).expect(200);
      expect(await t.stock(p.id)).toBe(5);
    });

    it('no se puede anular una compra de la que ya se vendió algo', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 20, costo: '5' }]).expect(201)).body;
      await t.http().post('/api/ventas').set(auth()).send({ items: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] }).expect(201);
      const res = await t.http().post(`/api/compras/${compra.id}/anular`).set(auth()).send({ tipo: 'Otro', descripcion: 'Cargada dos veces' }).expect(409);
      expect(res.body.message).toContain('ajuste');
      expect(await t.stock(p.id)).toBe(19);
    });

    it('un proveedor que no existe se rechaza', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      await comprar([{ productoId: p.id, cantidad: 1, costo: '1' }], admin, { proveedorId: 9999 }).expect(400);
    });

    it('la compra muestra el nombre del proveedor del catálogo', async () => {
      const p = await t.crearProducto({ existencia: 0 });
      const compra = (await comprar([{ productoId: p.id, cantidad: 1, costo: '1' }]).expect(201)).body;
      expect(compra.proveedor).toEqual({ id: proveedorId, nombre: 'Droguería Inti' });
      const lista = (await t.http().get('/api/compras?q=Inti').set(auth()).expect(200)).body;
      expect(lista.datos.some((c: { id: number }) => c.id === compra.id)).toBe(true);
    });

    it('con proveedor, sugiere lo que ya se le compró con su último costo', async () => {
      const p = await t.crearProducto({ existencia: 0, codigo: 'PROV-SUG' });
      await comprar([{ productoId: p.id, cantidad: 5, costo: '2.40' }]).expect(201);
      const sugeridos = (await t.http().get(`/api/compras/productos?proveedorId=${proveedorId}`).set(auth()).expect(200)).body;
      expect(sugeridos.find((x: { id: number }) => x.id === p.id)).toMatchObject({ delProveedor: { costo: '2.40' } });
      const sinProveedor = (await t.http().get('/api/compras/productos?q=PROV-SUG').set(auth()).expect(200)).body;
      expect(sinProveedor[0]).toMatchObject({ id: p.id, exacto: true, delProveedor: null });
      expect((await t.http().get('/api/compras/productos').set(auth()).expect(200)).body).toEqual([]);
    });

    it('sin permiso "compras" no entra', async () => {
      const cajero = (await t.crearUsuario('cajero', ['nueva_venta'])).token;
      await t.http().get('/api/compras').set(auth(cajero)).expect(403);
    });
  });

  describe('ajustes de inventario', () => {
    it('resta o suma stock con motivo y queda registrado', async () => {
      const p = await t.crearProducto({ existencia: 10 });
      await t.http().post(`/api/productos/${p.id}/ajustes`).set(auth()).send({ cantidad: -3, motivo: 'Rotura de frascos' }).expect(201);
      expect(await t.stock(p.id)).toBe(7);
      const ajuste = await t.prisma.ajusteInventario.findFirstOrThrow({ where: { productoId: p.id } });
      expect(ajuste).toMatchObject({ cantidad: -3, motivo: 'Rotura de frascos' });
    });

    it('no deja el stock en negativo', async () => {
      const p = await t.crearProducto({ existencia: 2 });
      const res = await t.http().post(`/api/productos/${p.id}/ajustes`).set(auth()).send({ cantidad: -5, motivo: 'Conteo físico' }).expect(400);
      expect(res.body.message).toContain('tiene 2');
      expect(await t.stock(p.id)).toBe(2);
    });
  });

  describe('alertas', () => {
    it('stock bajo según el mínimo de cada producto, y agotados aparte', async () => {
      const base = (await t.http().get('/api/productos/resumen').set(auth()).expect(200)).body;
      await t.crearProducto({ existencia: 4, stockMinimo: 5 }); // bajo
      await t.crearProducto({ existencia: 6, stockMinimo: 5 }); // ok
      await t.crearProducto({ existencia: 0 }); // agotado
      const r = (await t.http().get('/api/productos/resumen').set(auth()).expect(200)).body;
      expect(r.stockBajo - base.stockBajo).toBe(1);
      expect(r.agotados - base.agotados).toBe(1);
    });

    it('el resumen ya no cuenta vencimientos', async () => {
      const r = (await t.http().get('/api/productos/resumen').set(auth()).expect(200)).body;
      expect(r).not.toHaveProperty('porVencer');
      const venc = (await t.http().get('/api/reportes/vencimientos').set(auth()).expect(200)).body;
      expect(venc.lotes).toEqual([]);
    });
  });
});
