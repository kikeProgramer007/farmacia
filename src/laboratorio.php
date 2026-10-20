<?php
require_once __DIR__ . '/includes/app.php';
$conexion = app_page('laboratorios');
$id_user = (int) $_SESSION['idUser'];
if (!empty($_POST)) {
    app_csrf();
    $alert = "";
    if (empty($_POST['laboratorio']) || empty($_POST['direccion'])) {
        $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
                        Todo los campos son obligatorio
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
    } else {
        $id = empty($_POST['id']) ? '' : app_id($_POST['id']);
        $laboratorio = mysqli_real_escape_string($conexion, (string) $_POST['laboratorio']);
        $direccion = mysqli_real_escape_string($conexion, (string) $_POST['direccion']);
        $result = 0;
        if (empty($id)) {
            $query = mysqli_query($conexion, "SELECT * FROM laboratorios WHERE activo=1 AND laboratorio = '$laboratorio'");
            $result = mysqli_fetch_array($query);
            if ($result > 0) {
                $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
                        El Laboratorio ya existe
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
            } else {
                $query_insert = mysqli_query($conexion, "INSERT INTO laboratorios(laboratorio, direccion) values ('$laboratorio', '$direccion')");
                if ($query_insert) {
                    $alert = '<div class="alert alert-success alert-dismissible fade show" role="alert">
                        Laboratorio registrado
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
                } else {
                    $alert = '<div class="alert alert-danger alert-dismissible fade show" role="alert">
                        Error al registrar
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
                }
            }
        } else {
            $sql_update = mysqli_query($conexion, "UPDATE laboratorios SET laboratorio = '$laboratorio', direccion = '$direccion' WHERE id = $id AND activo=1");
            if ($sql_update) {
                $alert = '<div class="alert alert-success alert-dismissible fade show" role="alert">
                        Laboratorio Modificado
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
            } else {
                $alert = '<div class="alert alert-danger alert-dismissible fade show" role="alert">
                        Error al modificar
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
            }
        }
    }

}
include_once "includes/header.php";
?>
<div class="widget-box no-margin-top">
    <div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-pencil-square-o" aria-hidden="true"></i> Registro y edición</h5></div>
    <div class="widget-body widget-main padding-8">
        <div class="row">
            <div class="col-md-12">
                <?php echo (isset($alert)) ? $alert : ''; ?>
                <form action="" method="post" autocomplete="off" id="formulario">
                    <div class="row">
                        <div class="col-md-4">
                            <div class="form-group form-group-sm">
                                <label for="laboratorio" class="text-dark font-weight-bold">laboratorio</label>
                                <input type="text" placeholder="Ingrese laboratorio" name="laboratorio" id="laboratorio" class="form-control input-sm">
                                <input type="hidden" name="id" id="id">
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="form-group form-group-sm">
                                <label for="direccion" class="text-dark font-weight-bold">Dirección</label>
                                <input type="text" placeholder="Ingrese Dirección" name="direccion" id="direccion" class="form-control input-sm">
                            </div>
                        </div>
                        <div class="col-md-4"><div class="form-group form-group-sm"><label class="hidden-xs hidden-sm">Acciones</label><div class="form-actions-bar">
                            <input type="submit" value="Registrar" class="btn btn-primary btn-sm input-small" id="btnAccion">
                            <input type="button" value="Nuevo" class="btn btn-success btn-sm input-small" id="btnNuevo" onclick="limpiar()">
                        </div></div></div>
                    </div>
                </form>
            </div>
            <div class="col-md-12">
                <h5 class="section-heading no-margin-top"><i class="fa fa-list-ul" aria-hidden="true"></i> Registros disponibles</h5>
                <div class="table-responsive">
                    <table class="table table-striped table-bordered table-condensed" id="tbl">
                        <thead class="thead-dark">
                            <tr>
                                <th>#</th>
                                <th>laboratorio</th>
                                <th>Dirección</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php
                            include "../conexion.php";

                            $query = mysqli_query($conexion, "SELECT * FROM laboratorios WHERE activo=1");
                            $result = mysqli_num_rows($query);
                            if ($result > 0) {
                                while ($data = mysqli_fetch_assoc($query)) { ?>
                                    <tr>
                                        <td><?php echo $data['id']; ?></td>
                                        <td><?php echo $data['laboratorio']; ?></td>
                                        <td><?php echo $data['direccion']; ?></td>
                                        <td style="width: 200px;">
                                            <a href="#" onclick="editarLab(<?php echo $data['id']; ?>)" class="btn btn-primary btn-minier"><i class='fa fa-edit'></i></a>
                                            <form action="eliminar_lab.php?id=<?php echo $data['id']; ?>" method="post" class="confirmar d-inline">
                                                <button class="btn btn-danger btn-minier" type="submit"><i class='fa fa-trash-o'></i> </button>
                                            </form>
                                        </td>
                                    </tr>
                            <?php }
                            } ?>
                        </tbody>

                    </table>
                </div>
            </div>
        </div>
    </div>
</div>
<?php include_once "includes/footer.php"; ?>