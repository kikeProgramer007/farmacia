<?php
require_once __DIR__ . '/app.php';
class ReportService {
    private static function snapshot(mysqli $db, callable $operation): array {
        $db->begin_transaction(MYSQLI_TRANS_START_WITH_CONSISTENT_SNAPSHOT | MYSQLI_TRANS_START_READ_ONLY);
        try { $result = $operation(); $db->commit(); return $result; }
        catch (Throwable $error) { $db->rollback(); throw $error; }
    }
    public static function range(array $input): array {
        $from = $input['desde'] ?? date('Y-m-01'); $to = $input['hasta'] ?? date('Y-m-d');
        foreach ([$from, $to] as $date) {
            if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date)) throw new AppProblem('Selecciona fechas válidas.');
            $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
            if (!$parsed || $parsed->format('Y-m-d') !== $date) throw new AppProblem('Selecciona fechas válidas.');
        }
        $first = new DateTimeImmutable($from); $last = new DateTimeImmutable($to);
        if ($last < $first || $first->diff($last)->days > 365) throw new AppProblem('El período debe estar ordenado y tener como máximo 366 días.');
        return [$from, $to, $last->modify('+1 day')->format('Y-m-d')];
    }
    public static function sales(mysqli $db, string $from, string $end): array {
        return self::snapshot($db, function () use ($db, $from, $end) {
        $parameters = [$from, $end];
        $summary = app_one($db, 'SELECT COUNT(*) AS sales,COALESCE(SUM(total),0) AS revenue,COALESCE(AVG(total),0) AS average FROM ventas WHERE activo=1 AND fecha>=? AND fecha<?', $parameters);
        $details = app_one($db, 'SELECT COALESCE(SUM(d.cantidad),0) AS units,COALESCE(SUM(d.descuento),0) AS discounts FROM detalle_venta d JOIN ventas v ON v.id=d.id_venta WHERE d.activo=1 AND v.activo=1 AND v.fecha>=? AND v.fecha<?', $parameters);
        $missing = app_one($db, 'SELECT COUNT(*) AS incomplete_sales FROM ventas v WHERE v.activo=1 AND v.fecha>=? AND v.fecha<? AND NOT EXISTS(SELECT 1 FROM detalle_venta d WHERE d.id_venta=v.id AND d.activo=1)', $parameters);
        return [
            'summary' => array_merge($summary, $details, $missing),
            'daily' => app_rows($db, 'SELECT DATE(fecha) AS day,COUNT(*) AS sales,SUM(total) AS revenue FROM ventas WHERE activo=1 AND fecha>=? AND fecha<? GROUP BY DATE(fecha) ORDER BY day', $parameters),
            'products' => app_rows($db, 'SELECT p.codigo,p.descripcion,SUM(d.cantidad) AS units,SUM(d.descuento) AS discounts,SUM(d.total) AS revenue FROM detalle_venta d JOIN ventas v ON v.id=d.id_venta JOIN producto p ON p.codproducto=d.id_producto WHERE d.activo=1 AND v.activo=1 AND v.fecha>=? AND v.fecha<? GROUP BY p.codproducto,p.codigo,p.descripcion ORDER BY units DESC,revenue DESC,p.codproducto LIMIT 20', $parameters),
            'sellers' => app_rows($db, 'SELECT u.nombre,COUNT(*) AS sales,SUM(v.total) AS revenue,AVG(v.total) AS average FROM ventas v JOIN usuario u ON u.idusuario=v.id_usuario WHERE v.activo=1 AND v.fecha>=? AND v.fecha<? GROUP BY u.idusuario,u.nombre ORDER BY revenue DESC,u.idusuario', $parameters)
        ];
        });
    }
    public static function inventory(mysqli $db, int $days = 30): array {
        if (!in_array($days, [30, 60, 90, 180], true)) throw new AppProblem('Horizonte de vencimiento no válido.');
        return self::snapshot($db, function () use ($db, $days) {
        $summary = app_one($db, "SELECT COUNT(*) AS products,COALESCE(SUM(existencia),0) AS units,COALESCE(SUM(existencia*precio),0) AS retail_value,COALESCE(SUM(existencia<=10),0) AS low_stock,COALESCE(SUM(existencia=0),0) AS out_of_stock,COALESCE(SUM(vencimiento<>'0000-00-00' AND vencimiento<CURDATE()),0) AS expired,COALESCE(SUM(vencimiento>=CURDATE() AND vencimiento<=DATE_ADD(CURDATE(),INTERVAL ? DAY)),0) AS expiring FROM producto WHERE activo=1", [$days]);
        $items = app_rows($db, "SELECT p.codigo,p.descripcion,p.existencia,p.precio,p.vencimiento,l.laboratorio,CASE WHEN p.vencimiento<>'0000-00-00' AND p.vencimiento<CURDATE() THEN 'Vencido' WHEN p.existencia=0 THEN 'Sin stock' WHEN p.vencimiento>=CURDATE() AND p.vencimiento<=DATE_ADD(CURDATE(),INTERVAL ? DAY) THEN 'Próximo a vencer' ELSE 'Stock bajo' END AS alert FROM producto p LEFT JOIN laboratorios l ON l.id=p.id_lab WHERE p.activo=1 AND (p.existencia<=10 OR (p.vencimiento<>'0000-00-00' AND p.vencimiento<=DATE_ADD(CURDATE(),INTERVAL ? DAY))) ORDER BY (p.vencimiento<>'0000-00-00' AND p.vencimiento<CURDATE()) DESC,p.existencia,p.vencimiento,p.descripcion LIMIT 1000", [$days, $days]);
        return ['summary' => $summary, 'items' => $items];
        });
    }
}
