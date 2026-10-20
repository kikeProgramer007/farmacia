<?php
require_once __DIR__ . '/includes/ReportService.php';
$conexion = app_page('');
$canSales = app_can($conexion, 'ventas'); $canInventory = app_can($conexion, 'productos');
if (!$canSales && !$canInventory) { header('Location: permisos.php'); exit; }
$tab = $_GET['vista'] ?? ($canSales ? 'ventas' : 'inventario');
if (!in_array($tab, ['ventas', 'inventario'], true) || ($tab === 'ventas' && !$canSales) || ($tab === 'inventario' && !$canInventory)) { http_response_code(403); exit('No tienes permiso para este reporte.'); }
$error = ''; $data = null;
try {
    $from = date('Y-m-01'); $to = date('Y-m-d'); $days = 30;
    if ($tab === 'ventas') {
        [$from, $to, $end] = ReportService::range($_GET);
        $data = ReportService::sales($conexion, $from, $end);
    } else {
        $days = isset($_GET['dias']) ? app_id($_GET['dias'], 'Días') : 30;
        $data = ReportService::inventory($conexion, $days);
    }
} catch (AppProblem $problem) { $error = $problem->getMessage(); $from = date('Y-m-01'); $to = date('Y-m-d'); $days = 30; }
if ($data && isset($_GET['exportar'])) {
    $export = (string) $_GET['exportar'];
    $exports = $tab === 'ventas' ? [
        'diario' => [['Fecha', 'Ventas', 'Importe neto'], $data['daily']],
        'productos' => [['Código', 'Producto', 'Unidades', 'Descuentos', 'Importe neto'], $data['products']],
        'vendedores' => [['Vendedor', 'Ventas', 'Importe neto', 'Ticket promedio'], $data['sellers']],
    ] : ['inventario' => [['Código', 'Producto', 'Existencia', 'Precio de venta', 'Vencimiento', 'Laboratorio', 'Alerta'], $data['items']]];
    if (!isset($exports[$export])) { http_response_code(400); exit('Exportación no válida.'); }
    header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="reporte-' . $export . '-' . date('Y-m-d') . '.csv"'); header('Cache-Control: no-store');
    $output = fopen('php://output', 'w'); fwrite($output, "\xEF\xBB\xBF"); fputcsv($output, $exports[$export][0]);
    foreach ($exports[$export][1] as $row) {
        // Spreadsheet formula escaping applies to untrusted textual cells in exported CSV.
        $cells = array_map(fn($value) => is_string($value) && preg_match('/^(?:[\x00-\x20]*[=+@\-]|[\t\r\n])/', $value) ? "'" . $value : $value, array_values($row));
        fputcsv($output, $cells);
    }
    fclose($output); exit;
}
function report_link(array $values): string { return 'reportes.php?' . http_build_query(array_merge($_GET, $values)); }
function report_number($value): string { return number_format((float) $value, 2, '.', ','); }
function report_pdf_controls(string $type,string $from,string $to,int $days): string {
    $parameters=['reporte'=>$type];
    if($type==='inventario')$parameters['dias']=$days;else{$parameters['desde']=$from;$parameters['hasta']=$to;}
    $url='pdf/reportes.php?'.http_build_query($parameters);
    return '<button type="button" class="btn btn-sm btn-primary js-report-pdf" data-pdf-url="'.app_escape($url).'" data-report-title="'.app_escape(['diario'=>'Ventas por día','productos'=>'Productos más vendidos','vendedores'=>'Ventas por vendedor','inventario'=>'Alertas de inventario'][$type]).'"><i class="fa fa-eye"></i> Previsualizar PDF</button> <a class="btn btn-sm btn-default" href="'.app_escape($url.'&download=1').'" download><i class="fa fa-file-pdf-o"></i> Descargar PDF carta</a> ';
}
include_once __DIR__ . '/includes/header.php';
?>
<ul class="nav nav-tabs">
    <?php if ($canSales): ?><li class="<?php echo $tab === 'ventas' ? 'active' : ''; ?>"><a href="<?php echo app_escape(report_link(['vista' => 'ventas'])); ?>"><i class="fa fa-line-chart"></i> Ventas</a></li><?php endif; ?>
    <?php if ($canInventory): ?><li class="<?php echo $tab === 'inventario' ? 'active' : ''; ?>"><a href="<?php echo app_escape(report_link(['vista' => 'inventario'])); ?>"><i class="fa fa-medkit"></i> Inventario actual</a></li><?php endif; ?>
</ul>
<div class="space-4" aria-hidden="true"></div>
<div class="widget-box no-margin-top"><div class="widget-main padding-8">
    <form method="get" class="form-inline report-filters">
        <input type="hidden" name="vista" value="<?php echo app_escape($tab); ?>">
        <?php if ($tab === 'ventas'): ?>
            <label for="desde">Desde</label> <input id="desde" name="desde" type="text" data-date-format="yyyy-mm-dd" placeholder="aaaa-mm-dd" autocomplete="off" class="form-control input-sm date-picker" value="<?php echo $from; ?>" required>
            <label for="hasta">Hasta</label> <input id="hasta" name="hasta" type="text" data-date-format="yyyy-mm-dd" placeholder="aaaa-mm-dd" autocomplete="off" class="form-control input-sm date-picker" value="<?php echo $to; ?>" required>
        <?php else: ?>
            <label for="dias">Próximos vencimientos</label> <select id="dias" name="dias" class="form-control input-sm"><?php foreach ([30,60,90,180] as $option): ?><option value="<?php echo $option; ?>" <?php echo $option === $days ? 'selected' : ''; ?>><?php echo $option; ?> días</option><?php endforeach; ?></select>
        <?php endif; ?>
        <button type="submit" class="btn btn-sm btn-primary"><i class="fa fa-filter"></i> Consultar</button>
        <?php if ($tab === 'ventas'): ?><a class="btn btn-sm btn-default" href="reportes.php?vista=ventas&amp;desde=<?php echo date('Y-m-d'); ?>&amp;hasta=<?php echo date('Y-m-d'); ?>">Hoy</a><a class="btn btn-sm btn-default" href="reportes.php?vista=ventas">Este mes</a><?php endif; ?>
    </form>
</div></div>
<?php if ($error): ?><div class="alert alert-warning" role="alert"><?php echo app_escape($error); ?></div><?php endif; ?>
<?php if ($data): $summary = $data['summary']; ?>
<div class="space-4" aria-hidden="true"></div>
<div class="report-summary">
<?php if ($tab === 'ventas'): ?>
    <?php foreach ([['Ventas', $summary['sales']], ['Importe neto vendido', report_number($summary['revenue'])], ['Ticket promedio', report_number($summary['average'])], ['Unidades vendidas', $summary['units']], ['Descuentos', report_number($summary['discounts'])]] as [$label, $value]): ?>
        <div class="well well-sm no-margin"><small><?php echo $label; ?></small><strong><?php echo app_escape($value); ?></strong></div>
    <?php endforeach; ?>
<?php else: ?>
    <?php foreach ([['Productos', $summary['products']], ['Sin stock', $summary['out_of_stock']], ['Stock ≤ 10', $summary['low_stock']], ['Vencidos', $summary['expired']], ['Por vencer', $summary['expiring']], ['Valor de venta del stock', report_number($summary['retail_value'])]] as [$label, $value]): ?>
        <div class="well well-sm no-margin"><small><?php echo $label; ?></small><strong><?php echo app_escape($value); ?></strong></div>
    <?php endforeach; ?>
<?php endif; ?>
</div>
<div class="space-4" aria-hidden="true"></div>
<?php if ($tab === 'ventas'): ?>
<p class="text-muted">Período: <?php echo $from . ' al ' . $to; ?>. Importes según las ventas guardadas. Los descuentos y las unidades se suman desde su detalle.</p>
<?php if ((int) $summary['incomplete_sales']): ?><p class="text-warning"><i class="fa fa-exclamation-triangle"></i> Hay <?php echo (int) $summary['incomplete_sales']; ?> venta(s) histórica(s) sin detalle de productos. Su importe está incluido; las unidades, descuentos y productos de esas ventas no se pueden reconstruir.</p><?php endif; ?>
<div class="tabbable"><ul class="nav nav-tabs"><li class="active"><a href="#report-daily" data-toggle="tab">Ventas por día</a></li><li><a href="#report-products" data-toggle="tab">20 productos más vendidos</a></li><li><a href="#report-sellers" data-toggle="tab">Por vendedor</a></li></ul><div class="tab-content padding-8">
<?php foreach ([['daily', 'diario', ['Fecha','Ventas','Importe neto']], ['products','productos',['Código','Producto','Unidades','Descuentos','Importe neto']], ['sellers','vendedores',['Vendedor','Ventas','Importe neto','Ticket promedio']]] as [$section, $export, $headings]): ?>
    <div class="tab-pane <?php echo $section === 'daily' ? 'active' : ''; ?>" id="report-<?php echo $section; ?>">
        <p class="report-export-actions"><?php echo report_pdf_controls($export,$from,$to,$days); ?><a class="btn btn-sm btn-default" href="<?php echo app_escape(report_link(['exportar' => $export])); ?>"><i class="fa fa-download"></i> Exportar CSV</a></p>
        <div class="table-responsive"><table class="table table-condensed table-striped table-bordered report-table"><thead><tr><?php foreach ($headings as $heading): ?><th><?php echo $heading; ?></th><?php endforeach; ?></tr></thead><tbody><?php foreach ($data[$section] as $row): ?><tr><?php foreach ($row as $key => $value): ?><td><?php echo app_escape(in_array($key, ['revenue','discounts','average'], true) ? report_number($value) : $value); ?></td><?php endforeach; ?></tr><?php endforeach; ?></tbody></table></div>
    </div>
<?php endforeach; ?>
</div></div>
<?php else: ?>
<p class="text-muted">Existencias actuales, independientemente de la fecha de venta. El valor es a precio de venta, no el costo de compra. Se detallan hasta 1.000 alertas.</p>
<p class="report-export-actions"><?php echo report_pdf_controls('inventario',$from,$to,$days); ?><a class="btn btn-sm btn-default" href="<?php echo app_escape(report_link(['exportar' => 'inventario'])); ?>"><i class="fa fa-download"></i> Exportar alertas CSV</a></p>
<div class="table-responsive"><table class="table table-condensed table-striped table-bordered report-table"><thead><tr><th>Código</th><th>Producto</th><th>Existencia</th><th>Precio</th><th>Vencimiento</th><th>Laboratorio</th><th>Alerta</th></tr></thead><tbody><?php foreach ($data['items'] as $row): ?><tr><?php foreach ($row as $key => $value): ?><td><?php echo app_escape($key === 'vencimiento' && $value === '0000-00-00' ? 'Sin fecha' : $value); ?></td><?php endforeach; ?></tr><?php endforeach; ?></tbody></table></div>
<?php endif; endif; ?>
<?php include_once __DIR__ . '/includes/footer.php'; ?>
