<?php
// Explicit, repeatable migration; never runs from a web request.
class PharmacySchema {
    public const TABLES = ['cliente','configuracion','detalle_permisos','detalle_temp','detalle_venta','laboratorios','permisos','presentacion','producto','tipos','usuario','ventas'];
    public static function migrate(mysqli $db): void {
        $name = $db->query('SELECT DATABASE()')->fetch_row()[0];
        foreach (self::TABLES as $table) {
            $columns = array_column($db->query('SHOW COLUMNS FROM `' . $table . '`')->fetch_all(MYSQLI_ASSOC), 'Field');
            if (!in_array('activo', $columns, true)) $db->query('ALTER TABLE `' . $table . '` ADD activo TINYINT(1) NOT NULL DEFAULT 1, ADD eliminado_en DATETIME NULL');
        }
        $columns = array_column($db->query('SHOW COLUMNS FROM ventas')->fetch_all(MYSQLI_ASSOC), 'Field');
        if (!in_array('importe_recibido', $columns, true)) $db->query('ALTER TABLE ventas ADD importe_recibido DECIMAL(10,2) NULL, ADD cambio DECIMAL(10,2) NULL');
        $db->query('ALTER TABLE ventas MODIFY fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP');
        // A mistakenly issued parent DELETE must not cascade into financial history.
        $statement = $db->prepare("SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.CONSTRAINT_SCHEMA=? AND k.REFERENCED_TABLE_NAME IS NOT NULL AND r.DELETE_RULE='CASCADE'");
        $statement->bind_param('s', $name); $statement->execute();
        foreach ($statement->get_result()->fetch_all(MYSQLI_ASSOC) as $fk) {
            foreach ($fk as $identifier) if (!preg_match('/^[a-zA-Z0-9_]+$/D', $identifier)) throw new RuntimeException('Unexpected schema identifier');
            $newName=substr($fk['CONSTRAINT_NAME'],0,55).'_keep';
            $db->query('ALTER TABLE `' . $fk['TABLE_NAME'] . '` DROP FOREIGN KEY `' . $fk['CONSTRAINT_NAME'] . '`, ADD CONSTRAINT `' . $newName . '` FOREIGN KEY (`' . $fk['COLUMN_NAME'] . '`) REFERENCES `' . $fk['REFERENCED_TABLE_NAME'] . '` (`' . $fk['REFERENCED_COLUMN_NAME'] . '`) ON DELETE RESTRICT ON UPDATE CASCADE');
        }
    }
}
