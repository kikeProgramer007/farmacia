<?php
session_start();
include_once "includes/header.php"; ?>
<div class="row">
    <div class="col-md-6 mx-auto">
        <div class="widget-box no-margin-top">
            <div class="widget-header widget-header-primary widget-header-small"><h5 class="widget-title">No tienes Permisos</h5></div>
            <div class="widget-body widget-main text-center padding-8">
                El adminsitrador no te asigno permiso a este módulo
                <br>
                <a class="btn btn-danger btn-sm" href="./">Atras</a>
            </div>
        </div>
    </div>
</div>
<?php include_once "includes/footer.php"; ?>