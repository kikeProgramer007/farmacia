<?php
require_once __DIR__ . '/RecordsService.php';
[$table,$key,$permission,$destination]=RecordsService::ENTITIES[$entity];
$db=app_page($permission);
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new AppProblem('La baja requiere una confirmación POST.',405);
    app_csrf();
    RecordsService::deactivate($db,$entity,app_id($_GET['id']??null),(int)$_SESSION['idUser']);
    $_SESSION['record_notice']=['success','Registro desactivado. Su historial se conserva.'];
} catch (AppProblem $error) { $_SESSION['record_notice']=['warning',$error->getMessage()]; }
header('Location: '.$destination); exit;
