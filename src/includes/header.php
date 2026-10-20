<?php
require_once __DIR__ . '/app.php';
if (empty($_SESSION['active'])) {
    header('Location: ../');
    exit;
}
if (!app_one(app_db(),'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1',[(int)$_SESSION['idUser']])) { $_SESSION=[]; header('Location: ../'); exit; }
if (empty($_SESSION['csrf_token'])) $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
// Presentation metadata only. Each module retains its existing access checks.
$uiPages = [
    'index.php' => ['Inicio', 'Resumen de la actividad de tu farmacia.', 'dashboard'],
    'productos.php' => ['Productos', 'Administra el catálogo, las existencias y los vencimientos.', 'medkit'],
    'clientes.php' => ['Clientes', 'Mantén a mano la información de tus clientes.', 'users'],
    'usuarios.php' => ['Usuarios', 'Gestiona las cuentas y sus permisos de acceso.', 'user'],
    'config.php' => ['Configuración', 'Información de la empresa para tus operaciones.', 'cogs'],
    'tipo.php' => ['Tipos', 'Organiza los productos por tipo de medicamento.', 'tags'],
    'presentacion.php' => ['Presentación', 'Gestiona las presentaciones de tus productos.', 'list-ul'],
    'laboratorio.php' => ['Laboratorios', 'Organiza los laboratorios y sus datos de contacto.', 'flask'],
    'ventas.php' => ['Nueva venta', 'Selecciona un cliente y agrega los productos a la venta.', 'shopping-cart'],
    'lista_ventas.php' => ['Historial de ventas', 'Consulta las ventas realizadas y sus comprobantes.', 'history'],
    'reportes.php' => ['Reportes', 'Ventas, productos e inventario con datos del sistema.', 'bar-chart'],
    'rol.php' => ['Permisos de usuario', 'Configura los módulos a los que puede acceder esta cuenta.', 'key'],
    'permisos.php' => ['Acceso restringido', 'Consulta con el administrador los permisos de tu cuenta.', 'lock'],
];
$uiCurrent = basename($_SERVER['PHP_SELF']);
$uiPage = $uiPages[$uiCurrent] ?? $uiPages['index.php'];
$uiUser = htmlspecialchars($_SESSION['nombre'] ?? $_SESSION['user'] ?? 'Usuario', ENT_QUOTES, 'UTF-8');
$uiNavigation = [
    'index.php', 'usuarios.php', 'config.php', 'tipo.php', 'presentacion.php',
    'laboratorio.php', 'productos.php', 'clientes.php', 'ventas.php', 'lista_ventas.php', 'reportes.php'
];
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="<?php echo htmlspecialchars($_SESSION['csrf_token'], ENT_QUOTES, 'UTF-8'); ?>">
    <title><?php echo $uiPage[0]; ?> | Sistema de Farmacia</title>
    <link rel="icon" href="../assets/img/pharmacy-mark.svg" type="image/svg+xml">
    <link rel="stylesheet" href="../assets/vendor/ace/css/bootstrap.min.css">
    <link rel="stylesheet" href="../assets/vendor/ace/font-awesome/css/font-awesome.min.css">
    <link rel="stylesheet" href="../assets/vendor/ace/css/chosen.min.css">
    <link rel="stylesheet" href="../assets/vendor/ace/css/bootstrap-datepicker3.min.css">
    <link rel="stylesheet" href="../assets/vendor/ace/css/ace.min.css" id="main-ace-style">
    <link rel="stylesheet" href="../assets/vendor/ace/css/ace-skins.min.css">
    <link rel="stylesheet" href="../assets/vendor/ace/css/jquery-ui.min.css">
    <link rel="stylesheet" href="../assets/css/custom/farmacia.css">
    <script src="../assets/vendor/ace/js/ace-extra.min.js"></script>
</head>
<body class="skin-3 pharmacy-app module-<?php echo pathinfo($uiCurrent, PATHINFO_FILENAME); ?>">
<a href="#main-content" class="skip-link">Ir al contenido principal</a>
<header id="navbar" class="navbar navbar-default navbar-fixed-top">
    <div class="navbar-container" id="navbar-container">
        <button type="button" class="navbar-toggle menu-toggler pull-left" id="menu-toggler" data-target="#sidebar" aria-controls="sidebar" aria-expanded="false" aria-label="Abrir menú de navegación">
            <span class="icon-bar"></span><span class="icon-bar"></span><span class="icon-bar"></span>
        </button>
        <div class="navbar-header pull-left">
            <a href="./" class="navbar-brand"><i class="fa fa-plus-square" aria-hidden="true"></i> <span>Sistema de Farmacia</span></a>
        </div>
        <div class="navbar-buttons navbar-header pull-right" role="navigation" aria-label="Cuenta de usuario">
            <ul class="nav ace-nav">
                <li class="dropdown-modal user-account">
                    <a data-toggle="dropdown" href="#" class="dropdown-toggle" id="user-menu" aria-label="Cuenta de <?php echo $uiUser; ?>" aria-haspopup="true" aria-expanded="false">
                        <span class="user-avatar"><i class="fa fa-user" aria-hidden="true"></i></span>
                        <span class="user-info"><small>Bienvenido/a</small><?php echo $uiUser; ?></span>
                        <i class="ace-icon fa fa-angle-down" aria-hidden="true"></i>
                    </a>
                    <ul class="user-menu dropdown-menu-right dropdown-menu dropdown-caret dropdown-close" aria-labelledby="user-menu">
                        <li class="dropdown-header"><?php echo $uiUser; ?></li>
                        <li><a href="#nuevo_pass" data-toggle="modal" data-target="#nuevo_pass"><i class="ace-icon fa fa-key" aria-hidden="true"></i> Cambiar contraseña</a></li>
                        <li class="divider"></li>
                        <li><a href="salir.php"><i class="ace-icon fa fa-sign-out" aria-hidden="true"></i> Cerrar sesión</a></li>
                    </ul>
                </li>
            </ul>
        </div>
    </div>
</header>
<div class="main-container" id="main-container">
    <aside id="sidebar" class="sidebar responsive sidebar-fixed" aria-label="Navegación principal">
        <div class="sidebar-heading"><span>ADMINISTRACIÓN</span><small>Gestión farmacéutica</small></div>
        <ul class="nav nav-list">
            <?php foreach ($uiNavigation as $uiLink):
                $uiItem = $uiPages[$uiLink];
                $uiActive = $uiCurrent === $uiLink || ($uiCurrent === 'rol.php' && $uiLink === 'usuarios.php'); ?>
                <li<?php echo $uiActive ? ' class="active"' : ''; ?>>
                    <a href="<?php echo $uiLink; ?>"<?php echo $uiActive ? ' aria-current="page"' : ''; ?> title="<?php echo $uiItem[0]; ?>">
                        <i class="menu-icon fa fa-<?php echo $uiItem[2]; ?>" aria-hidden="true"></i>
                        <span class="menu-text"><?php echo $uiItem[0]; ?></span>
                    </a><b class="arrow"></b>
                </li>
            <?php endforeach; ?>
        </ul>
        <div class="sidebar-toggle sidebar-collapse" id="sidebar-collapse">
            <button type="button" class="sidebar-collapse-button" data-toggle="collapse" aria-label="Contraer menú lateral" aria-expanded="true">
                <i id="sidebar-toggle-icon" class="ace-icon fa fa-angle-double-left" data-icon1="ace-icon fa fa-angle-double-left" data-icon2="ace-icon fa fa-angle-double-right" aria-hidden="true"></i>
            </button>
        </div>
        <div class="sidebar-caption"><i class="fa fa-heartbeat" aria-hidden="true"></i><span> Tu farmacia, organizada.</span></div>
    </aside>
    <main class="main-content" id="main-content" tabindex="-1">
        <div class="main-content-inner">
            <nav class="breadcrumbs no-margin" id="breadcrumbs" aria-label="Ruta de navegación">
                <ol class="breadcrumb">
                    <li><i class="ace-icon fa fa-home home-icon" aria-hidden="true"></i><a href="./">Inicio</a></li>
                    <li class="active" aria-current="page"><?php echo $uiPage[0]; ?></li>
                </ol>
            </nav>
            <div class="page-content no-padding-bottom">
                <div class="page-header">
                    <h1><?php echo $uiPage[0]; ?> <small><i class="ace-icon fa fa-angle-double-right" aria-hidden="true"></i> <?php echo $uiPage[1]; ?></small></h1>
                </div>
                <?php if (isset($_SESSION['record_notice'])): [$noticeType,$noticeText]=$_SESSION['record_notice']; unset($_SESSION['record_notice']); ?><div class="alert alert-<?php echo app_escape($noticeType); ?>" role="alert"><?php echo app_escape($noticeText); ?></div><?php endif; ?>
