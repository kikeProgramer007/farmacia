<?php
require_once __DIR__ . '/app.php';
class RecordsService {
    public static function permissions(mysqli $db, int $user, array $permissions): void {
        $db->begin_transaction();
        try {
            if (!app_one($db,'SELECT idusuario FROM usuario WHERE idusuario=? AND activo=1 FOR UPDATE',[$user])) throw new AppProblem('Usuario no disponible.');
            $ids=[];
            foreach($permissions as $value) {
                $id=app_id($value,'Permiso');
                if (!app_one($db,'SELECT id FROM permisos WHERE id=? AND activo=1',[$id])) throw new AppProblem('Permiso no disponible.');
                $ids[$id]=$id;
            }
            app_query($db,'UPDATE detalle_permisos SET activo=0,eliminado_en=NOW() WHERE id_usuario=? AND activo=1',[$user]);
            foreach($ids as $id) {
                $old=app_one($db,'SELECT id FROM detalle_permisos WHERE id_usuario=? AND id_permiso=? ORDER BY id LIMIT 1',[$user,$id]);
                if ($old) app_query($db,'UPDATE detalle_permisos SET activo=1,eliminado_en=NULL WHERE id=?',[(int)$old['id']]);
                else app_query($db,'INSERT INTO detalle_permisos(id_usuario,id_permiso) VALUES(?,?)',[$user,$id]);
            }
            $db->commit();
        } catch(Throwable $error) { $db->rollback(); throw $error; }
    }
    public const ENTITIES = [
        'cliente'=>['cliente','idcliente','clientes','clientes.php'],
        'producto'=>['producto','codproducto','productos','productos.php'],
        'usuario'=>['usuario','idusuario','usuarios','usuarios.php'],
        'tipo'=>['tipos','id','tipos','tipo.php'],
        'present'=>['presentacion','id','presentacion','presentacion.php'],
        'lab'=>['laboratorios','id','laboratorios','laboratorio.php'],
    ];
    public static function deactivate(mysqli $db, string $entity, int $id, int $actor): void {
        if (!isset(self::ENTITIES[$entity])) throw new AppProblem('Registro no válido.');
        [$table,$key] = self::ENTITIES[$entity];
        if ($entity === 'usuario' && ($id === 1 || $id === $actor)) throw new AppProblem('No puedes desactivar al administrador principal ni tu propia cuenta.');
        $statement=app_query($db,"UPDATE `$table` SET activo=0,eliminado_en=NOW() WHERE `$key`=? AND activo=1",[$id]);
        if (!$statement->affected_rows) throw new AppProblem('El registro ya estaba inactivo o no existe.',404);
    }
}
