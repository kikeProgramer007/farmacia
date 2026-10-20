<?php
require_once __DIR__ . '/includes/app.php';
$conexion = app_page('nueva_venta');
$customers = app_rows($conexion,'SELECT idcliente,nombre,telefono,direccion FROM cliente WHERE activo=1 ORDER BY nombre,idcliente');
include_once __DIR__ . '/includes/header.php';
?>
<section id="sales-workspace" data-user="<?php echo (int) $_SESSION['idUser']; ?>">
    <div class="widget-box no-margin-top">
        <div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-user"></i> Cliente de la venta</h5></div>
        <div class="widget-main padding-8">
            <div class="row">
                <div class="col-md-5"><div class="form-group form-group-sm no-margin-bottom"><label for="sale-customer">Buscar cliente por nombre o teléfono</label><select id="sale-customer" class="chosen-select form-control input-sm" data-placeholder="Selecciona un cliente"><option value=""></option><?php foreach($customers as $client): ?><option value="<?php echo (int)$client['idcliente']; ?>" data-name="<?php echo app_escape($client['nombre']); ?>" data-phone="<?php echo app_escape($client['telefono']); ?>" data-address="<?php echo app_escape($client['direccion']); ?>"><?php echo app_escape($client['nombre'].' · '.$client['telefono']); ?></option><?php endforeach; ?></select></div></div>
                <div class="col-md-3"><div class="form-group form-group-sm no-margin-bottom"><label for="sale-phone">Teléfono</label><input id="sale-phone" class="form-control input-sm" readonly tabindex="-1"></div></div>
                <div class="col-md-4"><div class="form-group form-group-sm no-margin-bottom"><label for="sale-address">Dirección</label><input id="sale-address" class="form-control input-sm" readonly tabindex="-1"></div></div>
            </div>
        </div>
    </div>
    <div class="space-4" aria-hidden="true"></div>
    <div class="widget-box no-margin-top">
        <div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-barcode"></i> Agregar productos</h5><span class="widget-toolbar no-border"><small>F2: buscar &nbsp;·&nbsp; F4: confirmar venta</small></span></div>
        <div class="widget-main padding-8">
            <form id="sale-product-form" autocomplete="off">
                <div class="row">
                    <div class="col-md-5"><div class="form-group form-group-sm no-margin-bottom"><label for="sale-product">Código de barras o nombre</label><input id="sale-product" class="form-control input-sm" placeholder="Escribe o escanea el código" autocomplete="off"><small id="sale-product-hint" class="text-muted" aria-live="polite">Solo se ofrecen productos con stock y sin vencer.</small></div></div>
                    <div class="col-md-2"><div class="form-group form-group-sm no-margin-bottom"><label for="sale-quantity">Cantidad</label><input id="sale-quantity" type="number" min="1" step="1" value="1" class="form-control input-sm sale-control" required></div></div>
                    <div class="col-md-2"><div class="form-group form-group-sm no-margin-bottom"><label for="sale-price">Precio unitario</label><input id="sale-price" class="form-control input-sm" readonly tabindex="-1"></div></div>
                    <div class="col-md-3"><label class="hidden-xs hidden-sm">Acción</label><div><button id="sale-add" class="btn btn-sm btn-primary sale-control" type="submit"><i class="fa fa-plus"></i> Agregar producto</button></div></div>
                </div>
            </form>
        </div>
    </div>
    <div class="space-4" aria-hidden="true"></div>
    <div class="clearfix"><h5 class="section-heading pull-left no-margin-top"><i class="fa fa-shopping-basket"></i> Detalle de venta <small id="sale-line-count"></small></h5><button id="sale-clear" class="btn btn-minier btn-default pull-right sale-control" type="button"><i class="fa fa-eraser"></i> Vaciar detalle</button></div>
    <p class="help-block no-margin-top">Edita la cantidad o el descuento total de una línea y presiona Enter o sal del campo para guardar.</p>
    <div id="sale-status" class="text-muted" role="status" aria-live="polite"></div>
    <div class="table-responsive sale-detail">
        <table class="table table-condensed table-striped" id="sale-lines">
            <thead><tr><th>Producto</th><th>Stock</th><th>Cantidad</th><th>Precio unit.</th><th>Descuento de línea</th><th>Importe</th><th>Acciones</th></tr></thead>
            <tbody id="sale-line-body"><tr><td colspan="7" class="center">Cargando detalle…</td></tr></tbody>
            <tfoot><tr><td colspan="4"><span id="sale-units">0 unidades</span></td><td>Subtotal: <strong id="sale-gross">0.00</strong><br>Descuentos: <strong id="sale-discount">0.00</strong></td><td colspan="2">Total a pagar: <strong id="sale-total" aria-live="polite">0.00</strong></td></tr></tfoot>
        </table>
    </div>
    <div class="space-4" aria-hidden="true"></div>
    <div class="sale-checkout-bar">
        <div class="form-inline"><label for="sale-received">Importe recibido</label> <input id="sale-received" class="form-control input-sm input-small sale-control" type="number" min="0" step="0.01" placeholder="0.00"> <button id="sale-exact" type="button" class="btn btn-sm btn-default sale-control">Pago exacto</button> <label for="sale-change">Cambio</label> <input id="sale-change" class="form-control input-sm input-small" value="0.00" readonly tabindex="-1"><small id="sale-payment-hint" class="text-muted" role="status"></small></div>
        <div><button id="sale-last-pdf" type="button" class="btn btn-sm btn-default" hidden><i class="fa fa-file-pdf-o"></i> Último comprobante</button> <button id="sale-checkout" type="button" class="btn btn-sm btn-primary sale-control" disabled><i class="fa fa-check"></i> Confirmar venta</button></div>
    </div>
</section>
<?php include_once __DIR__ . '/includes/footer.php'; ?>
