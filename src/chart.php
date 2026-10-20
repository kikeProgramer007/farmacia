<?php
require_once __DIR__ . '/includes/app.php';
app_session();
if (empty($_SESSION['active']) || empty($_SESSION['idUser'])) { http_response_code(401); exit('0'); }
$db = app_db();
if (!app_one($db,'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1',[(int)$_SESSION['idUser']])) {http_response_code(401);exit('0');}
header('Content-Type: text/plain; charset=utf-8');
if (($_POST['action'] ?? '') === 'sales') {
    echo json_encode(app_rows($db, 'SELECT descripcion,existencia FROM producto WHERE activo=1 AND existencia<=10 ORDER BY existencia,codproducto LIMIT 10'));
} elseif (($_POST['action'] ?? '') === 'polarChart') {
    echo json_encode(app_rows($db, 'SELECT p.descripcion,SUM(d.cantidad) AS cantidad FROM producto p JOIN detalle_venta d ON d.id_producto=p.codproducto JOIN ventas v ON v.id=d.id_venta WHERE v.activo=1 AND d.activo=1 GROUP BY p.codproducto,p.descripcion ORDER BY cantidad DESC,p.codproducto LIMIT 5'));
} else { http_response_code(400); echo '0'; }
