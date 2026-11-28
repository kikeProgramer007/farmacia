(function ($) {
    'use strict';
    $(function () {
        $.fn.datepicker.dates.es = {days:['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'],daysShort:['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],daysMin:['Do','Lu','Ma','Mi','Ju','Vi','Sá'],months:['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],monthsShort:['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],today:'Hoy',monthsTitle:'Meses',clear:'Limpiar',weekStart:1,format:'yyyy-mm-dd'};
        $('.date-picker').datepicker({format:'yyyy-mm-dd',language:'es',orientation:'auto bottom',autoclose:true,todayHighlight:true,clearBtn:true,forceParse:false});
        $('.report-filters').each(function(){var fields=$(this).find('.date-picker');if(fields.length===2)$(this).datepicker({inputs:fields,format:'yyyy-mm-dd',language:'es',orientation:'auto bottom',autoclose:true,todayHighlight:true,forceParse:false});});
        // Add CSRF to existing POST forms, including each deactivate action.
        $('form[method="post"]').each(function () {
            if (!this.querySelector('[name="csrf_token"]')) $('<input>',{type:'hidden',name:'csrf_token',value:document.querySelector('meta[name="csrf-token"]').content}).appendTo(this);
        });
    });
})(jQuery);
