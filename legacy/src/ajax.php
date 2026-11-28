<?php
// Legacy account/CRUD editors keep their response contracts; sales use venta_api.php.
require_once __DIR__ . '/includes/app.php';
app_session();
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
try {
    if (empty($_SESSION['active']) || empty($_SESSION['idUser'])) throw new AppProblem('La sesión terminó.', 401);
    $db = app_db();
    $editors = [
        'editarCliente' => ['clientes', 'SELECT * FROM cliente WHERE activo=1 AND idcliente=?'],
        'editarUsuario' => ['usuarios', 'SELECT * FROM usuario WHERE activo=1 AND idusuario=?'],
        'editarProducto' => ['productos', 'SELECT * FROM producto WHERE activo=1 AND codproducto=?'],
        'editarTipo' => ['tipos', 'SELECT * FROM tipos WHERE activo=1 AND id=?'],
        'editarPresent' => ['presentacion', 'SELECT * FROM presentacion WHERE activo=1 AND id=?'],
        'editarLab' => ['laboratorios', 'SELECT * FROM laboratorios WHERE activo=1 AND id=?'],
    ];
    foreach ($editors as $action => [$permission, $sql]) {
        if (!isset($_GET[$action])) continue;
        if (!app_can($db, $permission)) throw new AppProblem('Sin permiso para este módulo.', 403);
        $data = app_one($db, $sql, [app_id($_GET['id'] ?? null)]);
        if (!$data) throw new AppProblem('El registro no existe.', 404);
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit;
    }
    if (isset($_POST['cambio'])) {
        app_csrf();
        $current = (string) ($_POST['actual'] ?? ''); $new = (string) ($_POST['nueva'] ?? '');
        if ($current === '' || $new === '') { echo 'Los campos estan vacios'; exit; }
        $user = app_one($db, 'SELECT idusuario FROM usuario WHERE activo=1 AND idusuario=? AND clave=?', [(int) $_SESSION['idUser'], md5($current)]);
        if (!$user) { echo 'dif'; exit; }
        app_query($db, 'UPDATE usuario SET clave=? WHERE activo=1 AND idusuario=?', [md5($new), (int) $_SESSION['idUser']]);
        echo 'ok'; exit;
    }
    // The previous GET mutations are deliberately no longer executable.
    throw new AppProblem('Utiliza el nuevo flujo de ventas.', 405);
} catch (AppProblem $error) { http_response_code($error->status); echo json_encode(['mensaje' => $error->getMessage()]); }
catch (Throwable $error) { error_log('Legacy AJAX: ' . $error->getMessage()); http_response_code(500); echo 'error'; }
