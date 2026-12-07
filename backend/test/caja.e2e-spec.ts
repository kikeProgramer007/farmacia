import { crearAppDePrueba, CLAVE_ADMIN, diasDesdeHoy, type AppDePrueba } from './utils/app-de-prueba.js';

// Arqueo de caja: totales del día, ganancia, efectivo/QR y servicios.
describe('Arqueo de caja', () => {
  let t: AppDePrueba;
  let admin: string;
  const hoy = diasDesdeHoy(0);

  beforeAll(async () => {
    t = await crearAppDePrueba();
    admin = await t.login('admin', CLAVE_ADMIN);
  });
  afterAll(() => t.cerrar());

  const vender = (body: object, token = admin) => t.http().post('/api/ventas').set('Authorization', `Bearer ${token}`).send(body).expect(201);
  const arqueo = (query = '', token = admin) => t.http().get(`/api/caja/arqueo?fecha=${hoy}${query}`).set('Authorization', `Bearer ${token}`);

  it('calcula ventas, ganancia, efectivo, QR y servicios del día', async () => {
    // Precio Bs 10.00, costo Bs 6.00 -> ganancia 4.00 por unidad
    const p = await t.crearProducto({ existencia: 50, precio: 1000, costo: 600 });
    const servicio = await t.prisma.servicio.create({ data: { nombre: 'Curación', precioCentavos: 2000 } });
    const vendedora = await t.crearUsuario('vendedora', ['nueva_venta']);

    // 1) 3 unidades en efectivo con Bs 2 de descuento: 28.00 (costo 18 -> ganancia 10)
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 3, descuento: '2' }] });
    // 2) 1 unidad + curación 20.00 por QR: 30.00 (ganancia de producto 4; el servicio no suma a ganancia)
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }, { tipo: 'servicio', servicioId: servicio.id, precio: '20' }], pago: { metodo: 'qr' } }, vendedora.token);
    // 3) 2 unidades mixto: 20.00 (QR 5, efectivo 15) -> ganancia 8
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 2 }], pago: { metodo: 'mixto', qr: '5' } });
    // 4) venta anulada: no suma
    const anulada = (await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 5 }] })).body;
    await t.http().post(`/api/ventas/${anulada.id}/anular`).set('Authorization', `Bearer ${admin}`).send({ tipo: 'Otro', descripcion: 'Error de cobro' }).expect(200);

    const a = (await arqueo().expect(200)).body;
    expect(a).toMatchObject({
      ventas: 3,
      unidades: 6,
      total: '78.00',
      productos: '58.00',
      servicios: '20.00',
      descuentos: '2.00',
      efectivo: '43.00',
      qr: '35.00',
      costo: '36.00',
      gananciaProductos: '22.00',
      ganancia: '22.00',
      margen: 37.9,
      lineasSinCosto: 0,
      anuladas: { cantidad: 1, total: '50.00' },
    });
    expect(a.porServicio).toEqual([{ nombre: 'Curación', cantidad: 1, total: '20.00' }]);
    expect(a.porVendedor.map((v: { nombre: string; total: string }) => [v.nombre, v.total])).toEqual([
      ['Administrador', '48.00'],
      ['vendedora', '30.00'],
    ]);

    // Filtrado por vendedor: 1 producto (ganancia 4) + servicio 20 (no entra en ganancia)
    const soloElla = (await arqueo(`&usuarioId=${vendedora.id}`).expect(200)).body;
    expect(soloElla).toMatchObject({ ventas: 1, total: '30.00', qr: '30.00', efectivo: '0.00', ganancia: '4.00', servicios: '20.00' });
  });

  it('avisa cuando se vendió un producto sin precio de compra', async () => {
    const p = await t.crearProducto({ existencia: 5, precio: 500, costo: 0 });
    await vender({ items: [{ tipo: 'producto', productoId: p.loteId, cantidad: 1 }] });
    const a = (await arqueo().expect(200)).body;
    expect(a.lineasSinCosto).toBe(1);
  });

  it('PDF con conteo de efectivo', async () => {
    const res = await t.http().get(`/api/caja/arqueo/pdf?fecha=${hoy}&contado=100`).set('Authorization', `Bearer ${admin}`).expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
  });

  it('sin el permiso "arqueo" no entra (aunque pueda vender y ver el historial)', async () => {
    const cajero = (await t.crearUsuario('cajero', ['nueva_venta', 'ventas'])).token;
    await arqueo('', cajero).expect(403);
  });
});
