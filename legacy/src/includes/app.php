<?php
// Shared support for the sales/reporting workflow; legacy modules remain independent.
class AppProblem extends RuntimeException {
    public int $status;
    public function __construct(string $message, int $status = 422) { parent::__construct($message); $this->status = $status; }
}
function app_session(): void {
    if (session_status() !== PHP_SESSION_ACTIVE) session_start();
    date_default_timezone_set('America/La_Paz');
    if (empty($_SESSION['csrf_token'])) $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}
function app_db(): mysqli {
    static $db;
    if (!$db) {
        require dirname(__DIR__, 2) . '/conexion.php';
        $db = $conexion;
        mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
        $db->set_charset('utf8mb4');
        $db->query("SET time_zone = '-04:00'");
    }
    return $db;
}
function app_query(mysqli $db, string $sql, array $parameters = []): mysqli_stmt {
    $statement = $db->prepare($sql);
    if ($parameters) {
        $types = implode('', array_map(fn($value) => is_int($value) ? 'i' : 's', $parameters));
        $statement->bind_param($types, ...$parameters);
    }
    $statement->execute();
    return $statement;
}
function app_rows(mysqli $db, string $sql, array $parameters = []): array {
    return app_query($db, $sql, $parameters)->get_result()->fetch_all(MYSQLI_ASSOC);
}
function app_one(mysqli $db, string $sql, array $parameters = []): ?array {
    return app_query($db, $sql, $parameters)->get_result()->fetch_assoc();
}
function app_can(mysqli $db, string $permission): bool {
    if (empty($_SESSION['active']) || empty($_SESSION['idUser'])) return false;
    if (!app_one($db,'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1',[(int)$_SESSION['idUser']])) return false;
    if ((int) $_SESSION['idUser'] === 1) return true;
    return (bool) app_one($db, 'SELECT d.id FROM detalle_permisos d JOIN permisos p ON p.id=d.id_permiso WHERE d.id_usuario=? AND p.nombre=? AND d.activo=1 AND p.activo=1 LIMIT 1', [(int) $_SESSION['idUser'], $permission]);
}
function app_page(string $permission, string $login = '../', string $denied = 'permisos.php'): mysqli {
    app_session();
    if (empty($_SESSION['active']) || empty($_SESSION['idUser'])) { header('Location: ' . $login); exit; }
    $db = app_db();
    if (!app_one($db,'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1',[(int)$_SESSION['idUser']])) { $_SESSION=[]; header('Location: '.$login); exit; }
    if ($permission !== '' && !app_can($db, $permission)) { header('Location: ' . $denied); exit; }
    return $db;
}
function app_json(array $data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function app_csrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? '';
    if (!is_string($token) || !hash_equals($_SESSION['csrf_token'] ?? '', $token)) throw new AppProblem('La sesión del formulario cambió. Recarga la página.', 403);
}
function app_id($value, string $label = 'Identificador'): int {
    $number = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);
    if ($number === false) throw new AppProblem($label . ' no válido.');
    return $number;
}
function app_cents($value): int {
    if (!is_scalar($value) || !preg_match('/^\d{1,8}(?:\.\d{1,2})?$/D', (string) $value)) throw new AppProblem('El importe debe ser positivo y tener como máximo dos decimales.');
    $parts = explode('.', (string) $value);
    return (int) $parts[0] * 100 + (int) str_pad($parts[1] ?? '', 2, '0');
}
function app_amount(int $cents): string { return sprintf('%d.%02d', intdiv($cents, 100), $cents % 100); }
function app_escape($value): string { return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
