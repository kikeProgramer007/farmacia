<?php
require_once __DIR__ . '/includes/RecordsService.php';
$conexion=app_page('usuarios');
$id=app_id($_GET['id']??null);
if (!app_one($conexion,'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1',[$id])) {header('Location: usuarios.php');exit;}
if ($_SERVER['REQUEST_METHOD']==='POST') {
    try {
        app_csrf();
        RecordsService::permissions($conexion,$id,is_array($_POST['permisos']??null)?$_POST['permisos']:[]);
        $alert='<div class="alert alert-success">Permisos actualizados.</div>';
    } catch(AppProblem $error){$alert='<div class="alert alert-warning">'.app_escape($error->getMessage()).'</div>';}
}
$sqlpermisos=app_query($conexion,'SELECT * FROM permisos WHERE activo=1')->get_result();
$consulta=app_rows($conexion,'SELECT id_permiso FROM detalle_permisos WHERE id_usuario=? AND activo=1',[$id]);
$datos=[]; foreach($consulta as $asignado) $datos[$asignado['id_permiso']]=true;
include_once 'includes/header.php';
?>

<div class="row">
    <div class="col-md-6 mx-auto">
        <div class="widget-box shadow-lg no-margin-top">
            <div class="widget-header widget-header-primary widget-header-small"><h5 class="widget-title">Permisos</h5></div>
            <div class="widget-body widget-main padding-8">
                <form method="post" action="">
                    <?php echo (isset($alert)) ? $alert : '' ; ?>
                    <?php while ($row = mysqli_fetch_assoc($sqlpermisos)) { ?>
                        <div class="permission-option no-margin-bottom">
                            <label for="permisos" class="p-2 text-uppercase"><?php echo $row['nombre']; ?></label>
                            <input id="permisos" type="checkbox" name="permisos[]" value="<?php echo $row['id']; ?>" <?php
                                                                                                                        if (isset($datos[$row['id']])) {
                                                                                                                            echo "checked";
                                                                                                                        }
                                                                                                                        ?>>
                        </div>
                    <?php } ?>
                    <br>
                    <button class="btn btn-primary btn-block btn-sm" type="submit">Modificar</button>
                </form>
            </div>
        </div>
    </div>
</div>
<?php include_once "includes/footer.php"; ?>