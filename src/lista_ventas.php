<?php
require_once __DIR__ . '/includes/ReportService.php';
$conexion = app_page('ventas');
$error = ''; $rows = [];
try {
    [$from, $to, $end] = ReportService::range($_GET);
    $rows = app_rows($conexion, 'SELECT v.id,v.id_cliente,v.total,v.fecha,c.nombre,u.nombre AS vendedor FROM ventas v JOIN cliente c ON c.idcliente=v.id_cliente JOIN usuario u ON u.idusuario=v.id_usuario WHERE v.activo=1 AND v.fecha>=? AND v.fecha<? ORDER BY v.fecha DESC,v.id DESC LIMIT 1000', [$from, $end]);
} catch (AppProblem $problem) { $error = $problem->getMessage(); $from = date('Y-m-01'); $to = date('Y-m-d'); }
include_once __DIR__ . '/includes/header.php';
?>
<div class="widget-box no-margin-top"><div class="widget-header widget-header-small"><h5 class="widget-title"><i class="fa fa-history"></i> Historial de ventas</h5></div><div class="widget-main padding-8">
    <form method="get" class="form-inline report-filters">
        <label for="history-from">Desde</label> <input id="history-from" class="form-control input-sm date-picker" type="text" data-date-format="yyyy-mm-dd" placeholder="aaaa-mm-dd" autocomplete="off" name="desde" value="<?php echo $from; ?>" required>
        <label for="history-to">Hasta</label> <input id="history-to" class="form-control input-sm date-picker" type="text" data-date-format="yyyy-mm-dd" placeholder="aaaa-mm-dd" autocomplete="off" name="hasta" value="<?php echo $to; ?>" required>
        <button type="submit" class="btn btn-sm btn-primary"><i class="fa fa-filter"></i> Filtrar</button>
        <a class="btn btn-sm btn-default" href="lista_ventas.php?desde=<?php echo date('Y-m-d'); ?>&amp;hasta=<?php echo date('Y-m-d'); ?>">Hoy</a>
        <a class="btn btn-sm btn-default" href="reportes.php"><i class="fa fa-bar-chart"></i> Reportes</a>
    </form>
    <div class="space-4" aria-hidden="true"></div>
    <?php if ($error): ?><div class="alert alert-warning" role="alert"><?php echo app_escape($error); ?></div><?php endif; ?>
    <p class="text-muted">Hasta 1.000 ventas recientes del período. Busca por cliente o vendedor; ajusta las fechas para consultar otros registros.</p>
    <div class="table-responsive"><table class="table table-striped table-condensed" id="tbl"><thead><tr><th>Venta</th><th>Cliente</th><th>Vendedor</th><th>Total</th><th>Fecha</th><th>Comprobante</th></tr></thead><tbody>
        <?php foreach ($rows as $row): ?><tr><td><?php echo (int) $row['id']; ?></td><td><?php echo app_escape($row['nombre']); ?></td><td><?php echo app_escape($row['vendedor']); ?></td><td><?php echo number_format((float) $row['total'], 2, '.', ','); ?></td><td><?php echo app_escape($row['fecha']); ?></td><td><button type="button" class="btn btn-minier btn-primary js-sale-pdf" data-sale="<?php echo (int) $row['id']; ?>" aria-label="Ver comprobante de venta <?php echo (int) $row['id']; ?>"><i class="fa fa-file-pdf-o"></i> Ver PDF</button></td></tr><?php endforeach; ?>
    </tbody></table></div>
</div></div>
<?php include_once __DIR__ . '/includes/footer.php'; ?>
