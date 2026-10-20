                <div class="space-4" aria-hidden="true"></div>
            </div>
            <footer class="pharmacy-footer well well-sm no-margin no-border no-padding-top no-padding-bottom"><span><i class="fa fa-plus-square" aria-hidden="true"></i> Sistema de Farmacia</span><span>Gestión y control farmacéutico &middot; <?php echo date('Y'); ?></span></footer>
        </div>
    </main>
</div>
<div id="nuevo_pass" class="modal fade" tabindex="-1" role="dialog" aria-labelledby="password-title" aria-hidden="true">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <button type="button" class="close" data-dismiss="modal" aria-label="Cerrar"><span aria-hidden="true">&times;</span></button>
                <h4 class="modal-title" id="password-title"><i class="fa fa-key" aria-hidden="true"></i> Cambiar contraseña</h4>
            </div>
            <div class="modal-body">
                <p class="text-muted">Ingresa tu contraseña actual y la nueva contraseña.</p>
                <form method="post" id="frmPass">
                    <div class="form-group form-group-sm">
                        <label for="actual">Contraseña actual</label>
                        <input id="actual" class="form-control input-sm" type="password" name="actual" placeholder="Contraseña actual" autocomplete="current-password" required>
                    </div>
                    <div class="form-group form-group-sm">
                        <label for="nueva">Contraseña nueva</label>
                        <input id="nueva" class="form-control input-sm" type="password" name="nueva" placeholder="Contraseña nueva" autocomplete="new-password" required>
                    </div>
                    <button class="btn btn-primary btn-block btn-sm" type="button" onclick="btnCambiar(event)"><i class="fa fa-check" aria-hidden="true"></i> Guardar contraseña</button>
                </form>
            </div>
        </div>
    </div>
</div>
<div id="receipt-modal" class="modal fade" tabindex="-1" role="dialog" aria-labelledby="receipt-title" aria-hidden="true">
    <div class="modal-dialog modal-lg" role="document"><div class="modal-content">
        <div class="modal-header"><button type="button" class="close" data-dismiss="modal" aria-label="Cerrar visor PDF"><span aria-hidden="true">&times;</span></button><h4 class="modal-title" id="receipt-title">Vista previa PDF</h4></div>
        <div class="modal-body padding-8"><p id="receipt-message" role="status" aria-live="polite">Preparando PDF…</p><button id="receipt-retry" type="button" class="btn btn-sm btn-default" hidden>Reintentar</button><iframe id="receipt-frame" title="Vista previa PDF" src="about:blank" hidden></iframe></div>
        <div class="modal-footer"><small class="pull-left text-muted">Puedes imprimir o descargar sin salir del sistema.</small><button id="receipt-expand" type="button" class="btn btn-sm btn-default" aria-pressed="false" aria-controls="receipt-frame"><i class="fa fa-expand"></i> <span>Expandir altura</span></button><button id="receipt-print" type="button" class="btn btn-sm btn-primary" disabled><i class="fa fa-print"></i> Imprimir</button><a id="receipt-download" class="btn btn-sm btn-default" href="#" download><i class="fa fa-download"></i> Descargar</a><button class="btn btn-sm btn-default" type="button" data-dismiss="modal">Cerrar</button></div>
    </div></div>
</div>
<script src="../assets/vendor/ace/js/jquery-2.1.4.min.js"></script>
<script src="../assets/vendor/ace/js/bootstrap.min.js"></script>
<script src="../assets/vendor/ace/js/jquery-ui.min.js"></script>
<script src="../assets/vendor/ace/js/chosen.jquery.min.js"></script>
<script src="../assets/vendor/ace/js/bootstrap-datepicker.min.js"></script>
<script src="../assets/js/custom/ace-controls.js"></script>
<script src="../assets/vendor/ace/js/jquery.dataTables.min.js"></script>
<script src="../assets/vendor/ace/js/jquery.dataTables.bootstrap.min.js"></script>
<script src="../assets/js/sweetalert2.all.min.js"></script>
<script src="../assets/js/custom/notificaciones.js"></script>
<script src="../assets/js/chart.min.js"></script>
<script src="../assets/vendor/ace/js/ace-elements.min.js"></script>
<script src="../assets/vendor/ace/js/ace.min.js"></script>
<script src="../assets/js/custom/farmacia.js"></script>
<script src="../assets/js/funciones.js"></script>
<script src="../assets/js/custom/pdf-viewer.js"></script>
<script src="../assets/js/custom/sales.js"></script>
</body>
</html>
