<?php
require_once __DIR__ . '/includes/app.php';
$conexion = app_page('');
$usuarios = mysqli_query($conexion, "SELECT * FROM usuario WHERE activo=1");
$total['usuarios'] = mysqli_num_rows($usuarios);
$clientes = mysqli_query($conexion, "SELECT * FROM cliente WHERE activo=1");
$total['clientes'] = mysqli_num_rows($clientes);
$productos = mysqli_query($conexion, "SELECT * FROM producto WHERE activo=1");
$total['productos'] = mysqli_num_rows($productos);
$ventas = mysqli_query($conexion, "SELECT * FROM ventas WHERE activo=1 AND fecha > CURDATE()");
$total['ventas'] = mysqli_num_rows($ventas);

include_once "includes/header.php";
?>
<!-- Content Row -->
<div class="row">
    <div class="col-sm-6 col-md-3"><div class="infobox infobox-blue"><div class="infobox-icon"><i class="ace-icon fa fa-user" aria-hidden="true"></i></div><div class="infobox-data"><span class="infobox-data-number"><?php echo $total['usuarios']; ?></span><div class="infobox-content"><a href="usuarios.php">Usuarios</a></div></div></div></div>

    <div class="col-sm-6 col-md-3"><div class="infobox infobox-green"><div class="infobox-icon"><i class="ace-icon fa fa-users" aria-hidden="true"></i></div><div class="infobox-data"><span class="infobox-data-number"><?php echo $total['clientes']; ?></span><div class="infobox-content"><a href="clientes.php">Clientes</a></div></div></div></div>
    <div class="col-sm-6 col-md-3"><div class="infobox infobox-blue"><div class="infobox-icon"><i class="ace-icon fa fa-medkit" aria-hidden="true"></i></div><div class="infobox-data"><span class="infobox-data-number"><?php echo $total['productos']; ?></span><div class="infobox-content"><a href="productos.php">Productos</a></div></div></div></div>
    <div class="col-sm-6 col-md-3"><div class="infobox infobox-grey"><div class="infobox-icon"><i class="ace-icon fa fa-shopping-cart" aria-hidden="true"></i></div><div class="infobox-data"><span class="infobox-data-number"><?php echo $total['ventas']; ?></span><div class="infobox-content"><a href="ventas.php">Ventas</a></div></div></div></div>
    <div class="clearfix"></div>
    <div class="space-4" aria-hidden="true"></div>
    <div class="widget-box dashboard-records no-margin-top">
        <div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-calendar-times-o" aria-hidden="true"></i> Productos vencidos</h5></div>
        <div class="widget-body widget-main padding-8">
            <div class="table-responsive">
                <table class="table table-danger table-bordered table-condensed" id="tbl">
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

                        $hoy = date('Y-m-d');
                        $query = mysqli_query($conexion, "SELECT p.*, t.id, t.tipo, pr.id, pr.nombre FROM producto p INNER JOIN tipos t ON p.id_tipo = t.id INNER JOIN presentacion pr ON p.id_presentacion = pr.id WHERE p.activo=1 AND p.vencimiento != '0000-00-00' AND p.vencimiento < '$hoy'");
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
    </div>
    <div class="space-4" aria-hidden="true"></div>
    <div class="col-md-6">
        <div class="widget-box chart-panel no-margin-top">
            <div class="widget-header widget-header-small"><h5 class="widget-title">Productos con stock mínimo</h5></div>
            <div class="widget-body widget-main padding-8">
                <canvas id="stockMinimo" height="140" role="img" aria-label="Gráfico de productos"></canvas>
            </div>
        </div>
    </div>
    <div class="col-md-6">
        <div class="widget-box chart-panel no-margin-top">
            <div class="widget-header widget-header-small"><h5 class="widget-title">Productos más vendidos</h5></div>
            <div class="widget-body widget-main padding-8">
                <canvas id="ProductosVendidos" height="140" role="img" aria-label="Gráfico de productos"></canvas>
            </div>
        </div>
    </div>
</div>

<?php include_once "includes/footer.php"; ?>