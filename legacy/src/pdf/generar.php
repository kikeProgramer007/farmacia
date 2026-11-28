<?php
require_once dirname(__DIR__) . '/includes/app.php';
app_session();
if (empty($_SESSION['active']) || empty($_SESSION['idUser'])) { http_response_code(401); exit('La sesión terminó.'); }
$conexion = app_db();
try {
    $id = app_id($_GET['v'] ?? null, 'Venta');
    $sale = app_one($conexion, 'SELECT v.*,c.nombre AS cliente,c.telefono AS cliente_telefono,c.direccion AS cliente_direccion,u.nombre AS vendedor FROM ventas v JOIN cliente c ON c.idcliente=v.id_cliente JOIN usuario u ON u.idusuario=v.id_usuario WHERE v.activo=1 AND v.id=?', [$id]);
    if (!$sale) throw new AppProblem('La venta no existe.', 404);
    if (!app_can($conexion, 'ventas') && !((int) $sale['id_usuario'] === (int) $_SESSION['idUser'] && app_can($conexion, 'nueva_venta'))) throw new AppProblem('No tienes permiso para ver este comprobante.', 403);
    $company = app_one($conexion, 'SELECT nombre,telefono,email,direccion FROM configuracion WHERE activo=1 ORDER BY id LIMIT 1');
    if (!$company) throw new AppProblem('Faltan los datos de la empresa.');
    $items = app_rows($conexion, 'SELECT d.*,p.codigo,p.descripcion FROM detalle_venta d JOIN producto p ON p.codproducto=d.id_producto WHERE d.activo=1 AND d.id_venta=? ORDER BY d.id', [$id]);
} catch (AppProblem $error) { http_response_code($error->status); exit($error->getMessage()); }
session_write_close();
require_once __DIR__ . '/receipt.php';
$pdf = build_receipt($company, $sale, $items);
header('Cache-Control: private, no-store');
$pdf->Output(isset($_GET['download']) ? 'D' : 'I', 'venta-' . $id . '.pdf');
