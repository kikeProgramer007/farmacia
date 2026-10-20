<?php
session_start();
if (!empty($_SESSION['active'])) {
    header('location: src/');
} else {
    if (!empty($_POST)) {
        $alert = '';
        if (empty($_POST['usuario']) || empty($_POST['clave'])) {
            $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
                        Ingrese usuario y contraseña
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
        } else {
            require_once "conexion.php";
            $user = mysqli_real_escape_string($conexion, $_POST['usuario']);
            $clave = md5(mysqli_real_escape_string($conexion, $_POST['clave']));
            $query = mysqli_query($conexion, "SELECT * FROM usuario WHERE activo=1 AND usuario = '$user' AND clave = '$clave'");
            mysqli_close($conexion);
            $resultado = mysqli_num_rows($query);
            if ($resultado > 0) {
                $dato = mysqli_fetch_array($query);
                $_SESSION['active'] = true;
                $_SESSION['idUser'] = $dato['idusuario'];
                $_SESSION['nombre'] = $dato['nombre'];
                $_SESSION['user'] = $dato['usuario'];
                header('Location: src/');
            } else {
                $alert = '<div class="alert alert-danger alert-dismissible fade show" role="alert">
                        Contraseña incorrecta
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
                session_destroy();
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Iniciar sesión | Sistema de Farmacia</title>
    <link rel="icon" href="assets/img/pharmacy-mark.svg" type="image/svg+xml">
    <link rel="stylesheet" href="assets/vendor/ace/css/bootstrap.min.css">
    <link rel="stylesheet" href="assets/vendor/ace/font-awesome/css/font-awesome.min.css">
    <link rel="stylesheet" href="assets/vendor/ace/css/ace.min.css">
    <link rel="stylesheet" href="assets/css/custom/farmacia.css">
</head>
<body class="no-skin login-page">
    <main class="login-layout">
        <section class="login-story" aria-label="Sistema de Farmacia">
            <div class="login-brand"><i class="fa fa-plus-square" aria-hidden="true"></i> Sistema de Farmacia</div>
            <div><h1>El cuidado empieza con una buena gestión.</h1><p>Productos, clientes y ventas en un solo lugar. Todo listo para tu jornada.</p></div>
            <small>Gestión y control farmacéutico</small>
        </section>
        <section class="login-form-area" aria-labelledby="login-title">
            <div class="login-box">
                <img class="login-logo" src="assets/img/pharmacy-mark.svg" alt="Farmacia">
                <span class="page-eyebrow">BIENVENIDO/A</span>
                <h2 id="login-title">Iniciar sesión</h2>
                <p>Ingresa tus datos para acceder al sistema.</p>
                <?php echo isset($alert) ? $alert : ''; ?>
                <form action="" method="post">
                    <div class="form-group">
                        <label for="exampleInputEmail1">Usuario</label>
                        <input type="text" class="form-control" id="exampleInputEmail1" placeholder="Ingresa tu usuario" name="usuario" autocomplete="username">
                    </div>
                    <div class="form-group">
                        <label for="exampleInputPassword1">Contraseña</label>
                        <input type="password" class="form-control" id="exampleInputPassword1" placeholder="Ingresa tu contraseña" name="clave" autocomplete="current-password">
                    </div>
                    <button class="btn btn-primary btn-block" type="submit">Ingresar <i class="fa fa-arrow-right" aria-hidden="true"></i></button>
                </form>
                <div class="login-caption"><i class="fa fa-heartbeat" aria-hidden="true"></i> Tu farmacia, organizada.</div>
            </div>
        </section>
    </main>
    <script src="assets/vendor/ace/js/jquery-2.1.4.min.js"></script>
    <script src="assets/vendor/ace/js/bootstrap.min.js"></script>
    <script src="assets/js/sweetalert2.all.min.js"></script>
    <script src="assets/js/custom/notificaciones.js"></script>
</body>
</html>
