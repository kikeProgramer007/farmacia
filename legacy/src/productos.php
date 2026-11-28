<?php
require_once __DIR__ . '/includes/app.php';
$conexion = app_page('productos');
$id_user = (int) $_SESSION['idUser'];
if (!empty($_POST)) {
    app_csrf();
    $alert = "";
    $id = empty($_POST['id']) ? '' : app_id($_POST['id']);
    $codigo = mysqli_real_escape_string($conexion, (string) $_POST['codigo']);
    $producto = mysqli_real_escape_string($conexion, (string) $_POST['producto']);
    $validPrice=true;
    try {$precio=app_amount(app_cents($_POST['precio']??''));} catch(AppProblem $error){$precio='0.00';$validPrice=false;}
    $cantidad=filter_var($_POST['cantidad']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>0,'max_range'=>2147483647]]);
    $tipo=(int)($_POST['tipo']??0); $presentacion=(int)($_POST['presentacion']??0); $laboratorio=(int)($_POST['laboratorio']??0);
    $validReferences=app_one($conexion,'SELECT id FROM tipos WHERE id=? AND activo=1',[$tipo]) && app_one($conexion,'SELECT id FROM presentacion WHERE id=? AND activo=1',[$presentacion]) && app_one($conexion,'SELECT id FROM laboratorios WHERE id=? AND activo=1',[$laboratorio]);
    $vencimiento = '0000-00-00';
    if (!empty($_POST['accion'])) {
        $vencimiento = mysqli_real_escape_string($conexion, (string) $_POST['vencimiento']);
    }
    $date=DateTimeImmutable::createFromFormat('!Y-m-d',$vencimiento);
    $validDate=$vencimiento==='0000-00-00' || ($date && $date->format('Y-m-d')===$vencimiento);
    if (empty($codigo) || empty($producto) || !$validReferences || !$validPrice || !$validDate || $precio <= 0 || $cantidad===false) {
        $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
                        Todo los campos son obligatorios
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
    } else {
        if (empty($id)) {
            $query = mysqli_query($conexion, "SELECT * FROM producto WHERE activo=1 AND codigo = '$codigo'");
            $result = mysqli_fetch_array($query);
            if ($result > 0) {
                $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
                        El codigo ya existe
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
            } else {
                $query_insert = mysqli_query($conexion, "INSERT INTO producto(codigo,descripcion,precio,existencia,id_lab,id_presentacion,id_tipo, vencimiento) values ('$codigo', '$producto', '$precio', '$cantidad', $laboratorio, $presentacion, $tipo, '$vencimiento')");
                if ($query_insert) {
                    $alert = '<div class="alert alert-success alert-dismissible fade show" role="alert">
                        Producto registrado
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
                } else {
                    $alert = '<div class="alert alert-danger" role="alert">
                    Error al registrar el producto
                  </div>';
                }
            }
        } else {
            $query_update = mysqli_query($conexion, "UPDATE producto SET codigo = '$codigo', descripcion = '$producto', precio= $precio, existencia = $cantidad, id_tipo=$tipo,id_presentacion=$presentacion,id_lab=$laboratorio,vencimiento = '$vencimiento' WHERE codproducto = $id AND activo=1");
            if ($query_update) {
                $alert = '<div class="alert alert-success alert-dismissible fade show" role="alert">
                        Producto Modificado
                        <button type="button" class="close" data-dismiss="alert" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>';
            } else {
                $alert = '<div class="alert alert-warning alert-dismissible fade show" role="alert">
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
<section class="widget-box product-form no-margin-top">
    <div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-plus-circle" aria-hidden="true"></i> Registro de producto</h5></div>
    <div class="widget-body widget-main padding-8">
        <form action="" method="post" autocomplete="off" id="formulario">
                            <?php echo isset($alert) ? $alert : ''; ?>
                            <div class="row">
                                <div class="col-md-3">
                                    <div class="form-group form-group-sm">
                                        <label for="codigo" class=" text-dark font-weight-bold"><i class="fa fa-barcode"></i> Código de Barras</label>
                                        <input type="text" placeholder="Ingrese código de barras" name="codigo" id="codigo" class="form-control input-sm">
                                        <input type="hidden" id="id" name="id">
                                    </div>
                                </div>
                                <div class="col-md-5">
                                    <div class="form-group form-group-sm">
                                        <label for="producto" class=" text-dark font-weight-bold">Producto</label>
                                        <input type="text" placeholder="Ingrese nombre del producto" name="producto" id="producto" class="form-control input-sm">
                                    </div>
                                </div>
                                <div class="col-md-2">
                                    <div class="form-group form-group-sm">
                                        <label for="precio" class=" text-dark font-weight-bold">Precio</label>
                                        <input type="text" placeholder="Ingrese precio" class="form-control input-sm" name="precio" id="precio">
                                    </div>
                                </div>
                                <div class="col-md-2">
                                    <div class="form-group form-group-sm">
                                        <label for="cantidad" class=" text-dark font-weight-bold">Cantidad</label>
                                        <input type="number" placeholder="Ingrese cantidad" class="form-control input-sm" name="cantidad" id="cantidad">
                                    </div>
                                </div>
                                <div class="col-md-3">
                                    <div class="form-group form-group-sm">
                                        <label for="tipo">Tipo</label>
                                        <select id="tipo" class="form-control input-sm" name="tipo" required>
                                            <?php
                                            $query_tipo = mysqli_query($conexion, "SELECT * FROM tipos WHERE activo=1");
                                            while ($datos = mysqli_fetch_assoc($query_tipo)) { ?>
                                                <option value="<?php echo $datos['id'] ?>"><?php echo $datos['tipo'] ?></option>
                                            <?php } ?>
                                        </select>
                                    </div>
                                </div>
                                <div class="col-md-3">
                                    <div class="form-group form-group-sm">
                                        <label for="presentacion">Presentación</label>
                                        <select id="presentacion" class="form-control input-sm" name="presentacion" required>
                                            <?php
                                            $query_pre = mysqli_query($conexion, "SELECT * FROM presentacion WHERE activo=1");
                                            while ($datos = mysqli_fetch_assoc($query_pre)) { ?>
                                                <option value="<?php echo $datos['id'] ?>"><?php echo $datos['nombre'] ?></option>
                                            <?php } ?>
                                        </select>
                                    </div>
                                </div>
                                <div class="col-md-3">
                                    <div class="form-group form-group-sm">
                                        <label for="laboratorio">Laboratorio</label>
                                        <select id="laboratorio" class="form-control input-sm" name="laboratorio" required>
                                            <?php
                                            $query_lab = mysqli_query($conexion, "SELECT * FROM laboratorios WHERE activo=1");
                                            while ($datos = mysqli_fetch_assoc($query_lab)) { ?>
                                                <option value="<?php echo $datos['id'] ?>"><?php echo $datos['laboratorio'] ?></option>
                                            <?php } ?>
                                        </select>
                                    </div>
                                </div>
                                <div class="col-md-3">
                                    <div class="form-group form-group-sm">
                                        <div class="field-checkbox"><input id="accion" class="form-check-input" type="checkbox" name="accion" value="si">
                                        <label for="accion">Controlar vencimiento</label></div>
                                        <label class="sr-only" for="vencimiento">Fecha de vencimiento</label>
                                        <input id="vencimiento" class="form-control input-sm date-picker" type="text" data-date-format="yyyy-mm-dd" placeholder="aaaa-mm-dd" autocomplete="off" name="vencimiento">
                                    </div>
                                </div>
                                <div class="col-md-12 form-actions-bar">
                                    <input type="submit" value="Registrar" class="btn btn-primary btn-sm input-small" id="btnAccion">
                                    <input type="button" value="Nuevo" onclick="limpiar()" class="btn btn-success btn-sm input-small" id="btnNuevo">
                                </div>
                            </div>

                        </form>
    </div>
</section>
<div class="space-4" aria-hidden="true"></div>
<section class="widget-box no-margin-top">
    <div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-list-ul" aria-hidden="true"></i> Catálogo de productos</h5></div>
    <div class="widget-body widget-main padding-8">
        <div class="table-responsive">
                <table class="table table-striped table-bordered table-condensed" id="tbl">
                    <thead class="thead-dark">
                        <tr>
                            <th>#</th>
                            <th>Código</th>
                            <th>Producto</th>
                            <th>Tipo</th>
                            <th>Presentacion</th>
                            <th>Precio</th>
                            <th>Stock</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php
                        include "../conexion.php";

                        $query = mysqli_query($conexion, "SELECT p.*, t.id, t.tipo, pr.id, pr.nombre FROM producto p INNER JOIN tipos t ON p.id_tipo = t.id INNER JOIN presentacion pr ON p.id_presentacion = pr.id WHERE p.activo=1");
                        $result = mysqli_num_rows($query);
                        if ($result > 0) {
                            while ($data = mysqli_fetch_assoc($query)) { ?>
                                <tr>
                                    <td><?php echo $data['codproducto']; ?></td>
                                    <td><?php echo $data['codigo']; ?></td>
                                    <td><?php echo $data['descripcion']; ?></td>
                                    <td><?php echo $data['tipo']; ?></td>
                                    <td><?php echo $data['nombre']; ?></td>
                                    <td><?php echo $data['precio']; ?></td>
                                    <td><?php echo $data['existencia']; ?></td>
                                    <td>
                                        <a href="#" onclick="editarProducto(<?php echo $data['codproducto']; ?>)" class="btn btn-primary btn-minier"><i class='fa fa-edit'></i></a>

                                        <form action="eliminar_producto.php?id=<?php echo $data['codproducto']; ?>" method="post" class="confirmar d-inline">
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
</section>
<?php include_once "includes/footer.php"; ?>
