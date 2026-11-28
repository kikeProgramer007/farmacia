(function ($) {
    'use strict';
    var blobUrl = null, controller = null, current = null, sequence = 0;
    async function openResource(resource) {
        current = resource; var request = ++sequence;
        if (controller) controller.abort(); controller = new AbortController();
        if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = null;
        $('#receipt-title').text(resource.title); $('#receipt-frame').attr('src', 'about:blank').prop('hidden', true);
        $('#receipt-message').text('Preparando PDF…').prop('hidden', false); $('#receipt-retry').prop('hidden', true);
        var downloadUrl = new URL(resource.url, location.href); downloadUrl.searchParams.set('download','1');
        $('#receipt-print').prop('disabled', true); $('#receipt-download').attr('href', downloadUrl.href).attr('download', resource.filename);
        $('#receipt-modal').modal('show');
        try {
            var response = await fetch(resource.url, {credentials: 'same-origin', signal: controller.signal});
            if (!response.ok || !(response.headers.get('content-type') || '').includes('application/pdf')) throw new Error(resource.error);
            var blob = await response.blob(); if (request !== sequence) return;
            blobUrl = URL.createObjectURL(blob); $('#receipt-frame').attr('src', blobUrl).prop('hidden', false); $('#receipt-message').prop('hidden', true); $('#receipt-print').prop('disabled', false);
        } catch (error) { if (error.name !== 'AbortError' && request === sequence) { $('#receipt-message').text(resource.error).prop('hidden', false); $('#receipt-retry').prop('hidden', false); } }
    }
    function open(id) {
        id = Number(id); if (!Number.isInteger(id) || id < 1) return;
        return openResource({url:'pdf/generar.php?v='+id,title:'Comprobante · Venta #'+id,filename:'venta-'+id+'.pdf',error:'No se pudo cargar el PDF. La venta sigue registrada; puedes reintentar desde aquí o desde el historial.'});
    }
    function openReport(url,title) {
        var parsed = new URL(url, location.href);
        if(parsed.origin !== location.origin || !parsed.pathname.endsWith('/pdf/reportes.php')) return;
        parsed.searchParams.delete('download');
        return openResource({url:parsed.href,title:'Reporte · '+title+' · Carta',filename:'reporte-'+(parsed.searchParams.get('reporte') || 'consulta')+'.pdf',error:'No se pudo cargar el reporte PDF. Comprueba la sesión y los filtros, o reintenta.'});
    }
    function expand(value) {
        $('#receipt-modal').toggleClass('pdf-expanded',value);
        $('#receipt-expand').attr('aria-pressed',String(value)).find('span').text(value?'Restaurar altura':'Expandir altura');
        $('#receipt-expand .fa').toggleClass('fa-expand',!value).toggleClass('fa-compress',value);
    }
    window.FarmaciaPdf = {open: open,openReport: openReport};
    $(function () {
        $(document).on('click', '.js-sale-pdf', function (event) { event.preventDefault(); open(this.dataset.sale); });
        $(document).on('click', '.js-report-pdf', function () { openReport(this.dataset.pdfUrl,this.dataset.reportTitle); });
        $('#receipt-retry').on('click', function () { if(current) openResource(current); });
        $('#receipt-expand').on('click', function () { expand(!$('#receipt-modal').hasClass('pdf-expanded')); });
        $('#receipt-print').on('click', function () { try { document.getElementById('receipt-frame').contentWindow.print(); } catch (error) { $('#receipt-message').text('Usa el icono de impresión del visor PDF o descarga el comprobante.').prop('hidden', false); } });
        $('#receipt-modal').on('shown.bs.modal', function () { $(this).attr('aria-hidden', 'false'); }).on('hidden.bs.modal', function () {
            $(this).attr('aria-hidden', 'true'); sequence++; if (controller) controller.abort(); $('#receipt-frame').attr('src', 'about:blank'); if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = null; expand(false);
        });
    });
})(jQuery);
