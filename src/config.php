<?php
require_once __DIR__ . '/includes/app.php';
$conexion = app_page('configuración');
$id_user = (int) $_SESSION['idUser'];
$query = mysqli_query($conexion, "SELECT * FROM configuracion WHERE activo=1");
$data = mysqli_fetch_assoc($query);
if ($_POST) {
    app_csrf();
    $alert = '';
    if (empty($_POST['nombre']) || empty($_POST['telefono']) || empty($_POST['email']) || empty($_POST['direccion'])) {
        $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
                        Todo los campos son obligatorios
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
    } else {
        $nombre = mysqli_real_escape_string($conexion, (string) $_POST['nombre']);
        $telefono = mysqli_real_escape_string($conexion, (string) $_POST['telefono']);
        $email = mysqli_real_escape_string($conexion, (string) $_POST['email']);
        $direccion = mysqli_real_escape_string($conexion, (string) $_POST['direccion']);
        $id = empty($_POST['id']) ? '' : app_id($_POST['id']);
        $update = mysqli_query($conexion, "UPDATE configuracion SET nombre = '$nombre', telefono = '$telefono', email = '$email', direccion = '$direccion' WHERE id = $id AND activo=1");
        if ($update) {
            $alert = '<div class="alert alert-success alert-dismissible fade show" role="alert">
                        Datos Actualizado
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
        }
    }
}
include_once "includes/header.php";
?>

<div class="row">
    <div class="col-md-6 mx-auto">
        <div class="widget-box no-margin-top">
            <div class="widget-header widget-header-primary widget-header-small"><h5 class="widget-title">Datos de la Empresa</h5></div>
            <div class="widget-body widget-main padding-8">
                <?php echo isset($alert) ? $alert : ''; ?>
                <form action="" method="post" class="p-3">
                    <div class="form-group form-group-sm">
                        <label>Nombre:</label>
                        <input type="hidden" name="id" value="<?php echo $data['id'] ?>">
                        <input type="text" name="nombre" class="form-control input-sm" value="<?php echo $data['nombre']; ?>" id="txtNombre" placeholder="Nombre de la Empresa" required>
                    </div>
                    <div class="form-group form-group-sm">
                        <label>Teléfono:</label>
                        <input type="number" name="telefono" class="form-control input-sm" value="<?php echo $data['telefono']; ?>" id="txtTelEmpresa" placeholder="teléfono de la Empresa" required>
                    </div>
                    <div class="form-group form-group-sm">
                        <label>Correo Electrónico:</label>
                        <input type="email" name="email" class="form-control input-sm" value="<?php echo $data['email']; ?>" id="txtEmailEmpresa" placeholder="Correo de la Empresa" required>
                    </div>
                    <div class="form-group form-group-sm">
                        <label>Dirección:</label>
                        <input type="text" name="direccion" class="form-control input-sm" value="<?php echo $data['direccion']; ?>" id="txtDirEmpresa" placeholder="Dirreción de la Empresa" required>
                    </div>
                    <div>
                        <button type="submit" class="btn btn-primary btn-sm"><i class="fa fa-save"></i> Modificar Datos</button>
                    </div>

                </form>
            </div>
        </div>
    </div>
</div>
<?php include_once "includes/footer.php"; ?>