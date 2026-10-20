<?php
require_once dirname(__DIR__).'/includes/ReportService.php';
app_session();
try {
    if(empty($_SESSION['active'])||empty($_SESSION['idUser']))throw new AppProblem('La sesión terminó. Inicia sesión para consultar reportes.',401);
    $type=$_GET['reporte']??'';
    if(!is_string($type)||!in_array($type,['diario','productos','vendedores','inventario'],true))throw new AppProblem('Reporte no válido.',400);
    $db=app_db();
    if(!app_can($db,$type==='inventario'?'productos':'ventas'))throw new AppProblem('No tienes permiso para este reporte.',403);
    $filters=['days'=>30,'from'=>date('Y-m-01'),'to'=>date('Y-m-d')];
    if($type==='inventario'){
        $filters['days']=isset($_GET['dias'])?app_id($_GET['dias'],'Días'):30;
        $data=ReportService::inventory($db,$filters['days']);
    }else{
        [$filters['from'],$filters['to'],$end]=ReportService::range($_GET);
        $data=ReportService::sales($db,$filters['from'],$end);
    }
    $company=app_one($db,'SELECT nombre FROM configuracion WHERE activo=1 ORDER BY id LIMIT 1');
    if(!$company)throw new AppProblem('Faltan los datos de la empresa.');
    session_write_close();
    require_once __DIR__.'/report-document.php';
    $pdf=build_report_document($type,$company,$data,$filters);
    $suffix=$type==='inventario'?date('Y-m-d'):$filters['from'].'-'.$filters['to'];
    header('Cache-Control: private, no-store');
    $pdf->Output(isset($_GET['download'])?'D':'I','reporte-'.$type.'-'.$suffix.'.pdf');
}catch(AppProblem $error){http_response_code($error->status);header('Content-Type: text/plain; charset=utf-8');echo $error->getMessage();}
catch(Throwable $error){error_log('Report PDF: '.$error->getMessage());http_response_code(500);header('Content-Type: text/plain; charset=utf-8');echo 'No se pudo generar el reporte. Puedes reintentar.';}
