<?php
require_once __DIR__ . '/includes/SalesService.php';
app_session();
try {
    if (empty($_SESSION['active']) || empty($_SESSION['idUser'])) throw new AppProblem('Tu sesión terminó. Inicia sesión nuevamente.', 401);
    $db = app_db();
    if (!app_can($db, 'nueva_venta')) throw new AppProblem('No tienes permiso para realizar ventas.', 403);
    $service = new SalesService($db, (int) $_SESSION['idUser']);
    $method = $_SERVER['REQUEST_METHOD'];
    $action = $method === 'GET' ? ($_GET['action'] ?? 'estado') : ($_POST['action'] ?? '');
    if ($method === 'GET') {
        if ($action === 'resultado') {
            $key = (string) ($_GET['checkout_key'] ?? '');
            $completed = $_SESSION['completed_sales'][$key] ?? null;
            app_json(['ok' => true, 'sale' => $completed && $completed['user'] === (int) $_SESSION['idUser'] ? $completed['sale'] : null]);
        }
        if ($action === 'buscar_productos') app_json(['ok' => true, 'items' => $service->products((string) ($_GET['q'] ?? ''))]);
        if ($action === 'buscar_clientes') app_json(['ok' => true, 'items' => $service->customers((string) ($_GET['q'] ?? ''))]);
        if ($action !== 'estado') throw new AppProblem('Operación no disponible mediante GET.', 405);
        $_SESSION['checkout_key'] = $_SESSION['checkout_key'] ?? bin2hex(random_bytes(24));
        app_json(['ok' => true, 'cart' => $service->state(), 'checkout_key' => $_SESSION['checkout_key']]);
    }
    if ($method !== 'POST') throw new AppProblem('Método no permitido.', 405);
    app_csrf();
    switch ($action) {
        case 'agregar': $cart = $service->add(app_id($_POST['product_id'] ?? null), app_id($_POST['quantity'] ?? null, 'Cantidad')); break;
        case 'actualizar': $cart = $service->update(app_id($_POST['line_id'] ?? null), app_id($_POST['quantity'] ?? null, 'Cantidad'), app_cents($_POST['discount'] ?? '0')); break;
        case 'quitar': $cart = $service->remove(app_id($_POST['line_id'] ?? null)); break;
        case 'vaciar': $cart = $service->remove(null); break;
        case 'finalizar':
            $key = (string) ($_POST['checkout_key'] ?? '');
            $completed = $_SESSION['completed_sales'][$key] ?? null;
            if ($completed && $completed['user'] === (int) $_SESSION['idUser']) app_json(['ok' => true, 'sale' => $completed['sale'], 'repeated' => true]);
            if (!$key || !hash_equals($_SESSION['checkout_key'] ?? '', $key)) throw new AppProblem('La confirmación de venta cambió. Recarga el detalle.', 409);
            $sale = $service->checkout(app_id($_POST['customer_id'] ?? null, 'Cliente'), (string) ($_POST['revision'] ?? ''), app_cents($_POST['received'] ?? ''));
            $_SESSION['completed_sales'][$key] = ['user' => (int) $_SESSION['idUser'], 'sale' => $sale];
            $_SESSION['completed_sales'] = array_slice($_SESSION['completed_sales'], -10, null, true);
            $_SESSION['checkout_key'] = bin2hex(random_bytes(24));
            app_json(['ok' => true, 'sale' => $sale]);
        default: throw new AppProblem('Operación no reconocida.', 400);
    }
    $_SESSION['checkout_key'] = $_SESSION['checkout_key'] ?? bin2hex(random_bytes(24));
    app_json(['ok' => true, 'cart' => $cart, 'checkout_key' => $_SESSION['checkout_key']]);
} catch (AppProblem $error) { app_json(['ok' => false, 'message' => $error->getMessage()], $error->status); }
catch (Throwable $error) { error_log('Sales API: ' . $error->getMessage()); app_json(['ok' => false, 'message' => 'No se pudo completar la operación. Los cambios se revirtieron; revisa el detalle antes de reintentar.'], 500); }
