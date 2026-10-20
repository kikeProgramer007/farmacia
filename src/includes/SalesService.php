<?php
require_once __DIR__ . '/app.php';

class SalesService {
    private mysqli $db;
    private int $user;
    public function __construct(mysqli $db, int $user) { $this->db = $db; $this->user = $user; }
    private function transaction(callable $operation): array {
        $this->db->begin_transaction();
        try {
            if (!app_one($this->db, 'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1 FOR UPDATE', [$this->user])) throw new AppProblem('La cuenta ya no está disponible.', 403);
            $result = $operation();
            $this->db->commit();
            return $result;
        } catch (Throwable $error) { $this->db->rollback(); throw $error; }
    }
    private function product(int $id): array {
        $product = app_one($this->db, 'SELECT * FROM producto WHERE codproducto=? FOR UPDATE', [$id]);
        if (!$product || !(int)$product['activo']) throw new AppProblem('El producto ya no está disponible.');
        if ($product['vencimiento'] !== '0000-00-00' && $product['vencimiento'] !== null && $product['vencimiento'] < date('Y-m-d')) throw new AppProblem('El producto está vencido y no puede venderse.');
        return $product;
    }
    private function amount(int $quantity, int $price, int $discount): int {
        $gross = $quantity * $price;
        if ($quantity < 1 || $quantity > 1000000) throw new AppProblem('La cantidad debe ser un entero mayor que cero.');
        if ($discount < 0 || $discount > $gross) throw new AppProblem('El descuento no puede superar el importe de la línea.');
        if ($gross > 9999999999) throw new AppProblem('El importe supera el límite permitido por la base de datos.');
        return $gross - $discount;
    }
    public function products(string $term): array {
        $term = trim($term);
        if ($term === '') return [];
        return app_rows($this->db, "SELECT codproducto AS id,codigo,descripcion,precio,existencia,vencimiento FROM producto WHERE activo=1 AND (codigo LIKE ? OR descripcion LIKE ?) AND existencia>0 AND (vencimiento='0000-00-00' OR vencimiento IS NULL OR vencimiento>=CURDATE()) ORDER BY (codigo=?) DESC,descripcion LIMIT 20", ['%' . $term . '%', '%' . $term . '%', $term]);
    }
    public function customers(string $term): array {
        return app_rows($this->db, 'SELECT idcliente AS id,nombre,telefono,direccion FROM cliente WHERE activo=1 AND (nombre LIKE ? OR telefono LIKE ?) ORDER BY nombre LIMIT 20', ['%' . trim($term) . '%', '%' . trim($term) . '%']);
    }
    public function state(bool $lock = false): array {
        $rows = app_rows($this->db, 'SELECT d.id,d.id_producto,d.cantidad,d.descuento,p.codigo,p.descripcion,p.precio,p.existencia,p.vencimiento,p.activo AS producto_activo FROM detalle_temp d JOIN producto p ON p.codproducto=d.id_producto WHERE d.id_usuario=? AND d.activo=1 ORDER BY d.id' . ($lock ? ' FOR UPDATE' : ''), [$this->user]);
        $items = []; $grossTotal = 0; $discountTotal = 0; $total = 0; $units = 0;
        $productQuantities = [];
        foreach ($rows as $row) $productQuantities[$row['id_producto']] = ($productQuantities[$row['id_producto']] ?? 0) + (int) $row['cantidad'];
        foreach ($rows as $row) {
            $quantity = (int) $row['cantidad'];
            $price = app_cents($row['precio']); $discount = app_cents($row['descuento']); $gross = $price * $quantity;
            $problems = [];
            if (!(int)$row['producto_activo']) $problems[] = 'Producto inactivo';
            if ($quantity < 1) $problems[] = 'Cantidad no válida';
            if ($productQuantities[$row['id_producto']] > (int) $row['existencia']) $problems[] = 'Stock insuficiente';
            if ($row['vencimiento'] && $row['vencimiento'] !== '0000-00-00' && $row['vencimiento'] < date('Y-m-d')) $problems[] = 'Producto vencido';
            if ($discount > $gross) $problems[] = 'Descuento mayor al importe';
            if ($gross > 9999999999) $problems[] = 'Importe fuera de límite';
            $net = max(0, $gross - $discount);
            $items[] = ['id' => (int) $row['id'], 'product_id' => (int) $row['id_producto'], 'code' => $row['codigo'], 'name' => $row['descripcion'], 'quantity' => $quantity, 'stock' => (int) $row['existencia'], 'price' => app_amount($price), 'discount' => app_amount($discount), 'gross' => app_amount(max(0, $gross)), 'total' => app_amount($net), 'problems' => $problems, 'expiry' => $row['vencimiento']];
            $grossTotal += $gross; $discountTotal += $discount; $total += $net; $units += $quantity;
        }
        return ['items' => $items, 'gross' => app_amount(max(0, $grossTotal)), 'discount' => app_amount($discountTotal), 'total' => app_amount($total), 'units' => $units, 'revision' => hash('sha256', json_encode($items))];
    }
    public function add(int $productId, int $quantity): array {
        return $this->transaction(function () use ($productId, $quantity) {
            $product = $this->product($productId);
            $existing = app_one($this->db, 'SELECT id,cantidad,descuento FROM detalle_temp WHERE activo=1 AND id_usuario=? AND id_producto=? ORDER BY id LIMIT 1', [$this->user, $productId]);
            $all = app_one($this->db, 'SELECT COALESCE(SUM(cantidad),0) AS quantity FROM detalle_temp WHERE activo=1 AND id_usuario=? AND id_producto=?', [$this->user, $productId]);
            if ($quantity < 1 || $quantity > 1000000 || $quantity + (int) $all['quantity'] > (int) $product['existencia']) throw new AppProblem('La cantidad supera el stock disponible.');
            $newQuantity = $quantity + (int) ($existing['cantidad'] ?? 0);
            $discount = app_cents($existing['descuento'] ?? '0');
            $net = $this->amount($newQuantity, app_cents($product['precio']), $discount);
            if ($existing) app_query($this->db, 'UPDATE detalle_temp SET cantidad=?,precio_venta=?,total=? WHERE id=? AND id_usuario=?', [$newQuantity, $product['precio'], app_amount($net), (int) $existing['id'], $this->user]);
            else app_query($this->db, 'INSERT INTO detalle_temp(id_usuario,id_producto,cantidad,precio_venta,descuento,total) VALUES(?,?,?,?,0,?)', [$this->user, $productId, $quantity, $product['precio'], app_amount($net)]);
            return $this->state();
        });
    }
    public function update(int $line, int $quantity, int $discount): array {
        return $this->transaction(function () use ($line, $quantity, $discount) {
            $item = app_one($this->db, 'SELECT * FROM detalle_temp WHERE activo=1 AND id=? AND id_usuario=?', [$line, $this->user]);
            if (!$item) throw new AppProblem('La línea ya no existe o pertenece a otro usuario.', 404);
            $product = $this->product((int) $item['id_producto']);
            $other = app_one($this->db, 'SELECT COALESCE(SUM(cantidad),0) AS quantity FROM detalle_temp WHERE activo=1 AND id_usuario=? AND id_producto=? AND id<>?', [$this->user, (int) $item['id_producto'], $line]);
            if ($quantity + (int) $other['quantity'] > (int) $product['existencia']) throw new AppProblem('La cantidad supera el stock disponible.');
            $net = $this->amount($quantity, app_cents($product['precio']), $discount);
            app_query($this->db, 'UPDATE detalle_temp SET cantidad=?,descuento=?,precio_venta=?,total=? WHERE id=? AND id_usuario=?', [$quantity, app_amount($discount), $product['precio'], app_amount($net), $line, $this->user]);
            return $this->state();
        });
    }
    public function remove(?int $line): array {
        return $this->transaction(function () use ($line) {
            if ($line === null) app_query($this->db, 'UPDATE detalle_temp SET activo=0,eliminado_en=NOW() WHERE activo=1 AND id_usuario=?', [$this->user]);
            else {
                $statement = app_query($this->db, 'UPDATE detalle_temp SET activo=0,eliminado_en=NOW() WHERE activo=1 AND id=? AND id_usuario=?', [$line, $this->user]);
                if (!$statement->affected_rows) throw new AppProblem('La línea ya no existe o pertenece a otro usuario.', 404);
            }
            return $this->state();
        });
    }
    public function checkout(int $customerId, string $revision, ?int $received = null): array {
        return $this->transaction(function () use ($customerId, $revision, $received) {
            $customer = app_one($this->db, 'SELECT idcliente FROM cliente WHERE idcliente=? AND activo=1 LOCK IN SHARE MODE', [$customerId]);
            if (!$customer) throw new AppProblem('Selecciona un cliente existente.');
            $products = app_rows($this->db, 'SELECT DISTINCT id_producto FROM detalle_temp WHERE activo=1 AND id_usuario=? ORDER BY id_producto', [$this->user]);
            foreach ($products as $product) $this->product((int) $product['id_producto']);
            $state = $this->state(true);
            if (!$state['items']) throw new AppProblem('Agrega al menos un producto a la venta.');
            if (!hash_equals($state['revision'], $revision)) throw new AppProblem('El detalle, los precios o el stock cambiaron. Revisa la venta y vuelve a confirmar.', 409);
            if (app_cents($state['total']) > 9999999999) throw new AppProblem('El total supera el límite permitido.');
            foreach ($state['items'] as $item) {
                if ($item['problems']) throw new AppProblem($item['name'] . ': ' . implode(', ', $item['problems']));
                $this->amount($item['quantity'], app_cents($item['price']), app_cents($item['discount']));
            }
            $net = app_cents($state['total']);
            $received = $received ?? $net;
            if ($received < $net || $received > 9999999999) throw new AppProblem('El importe recibido debe cubrir el total de la venta.');
            $change = $received - $net;
            app_query($this->db, 'INSERT INTO ventas(id_cliente,total,id_usuario,importe_recibido,cambio) VALUES(?,?,?,?,?)', [$customerId, $state['total'], $this->user,app_amount($received),app_amount($change)]);
            $saleId = (int) $this->db->insert_id;
            foreach ($state['items'] as $item) {
                $stock = app_query($this->db, 'UPDATE producto SET existencia=existencia-? WHERE codproducto=? AND existencia>=?', [$item['quantity'], $item['product_id'], $item['quantity']]);
                if ($stock->affected_rows !== 1) throw new AppProblem('El stock cambió. Revisa las cantidades.', 409);
                app_query($this->db, 'INSERT INTO detalle_venta(id_producto,id_venta,cantidad,descuento,precio,total) VALUES(?,?,?,?,?,?)', [$item['product_id'], $saleId, $item['quantity'], $item['discount'], $item['price'], $item['total']]);
            }
            app_query($this->db, 'UPDATE detalle_temp SET activo=0,eliminado_en=NOW() WHERE activo=1 AND id_usuario=?', [$this->user]);
            return ['id' => $saleId, 'customer_id' => $customerId, 'total' => $state['total'], 'received'=>app_amount($received), 'change'=>app_amount($change), 'pdf_url' => 'pdf/generar.php?v=' . $saleId];
        });
    }
}
