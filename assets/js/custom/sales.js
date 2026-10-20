(function ($) {
    'use strict';
    $(function () {
        if (!document.getElementById('sales-workspace')) return;
        var cart = null, customer = null, selected = null, checkoutKey = '', busy = false, lastSale = null, pendingChange = Promise.resolve(true);
        var customerKey = 'pharmacy-sale-customer-' + $('#sales-workspace').data('user');
        var csrf = document.querySelector('meta[name="csrf-token"]').content;
        function escape(value) { return $('<span>').text(String(value)).html().replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
        function notify(message, icon) { return Swal.fire({toast: true, position: 'top-end', icon: icon || 'success', title: message, timer: 3500, timerProgressBar: true, showConfirmButton: false, showCloseButton: true}); }
        async function api(action, data, write) {
            var options = {credentials: 'same-origin', headers: {'Accept': 'application/json'}};
            var url = 'venta_api.php';
            if (write) { options.method = 'POST'; options.headers['X-CSRF-Token'] = csrf; options.body = new URLSearchParams(Object.assign({action: action}, data)); }
            else url += '?' + new URLSearchParams(Object.assign({action: action}, data));
            var response = await fetch(url, options), json;
            try { json = await response.json(); } catch (error) { throw new Error('La respuesta no es válida. Verifica la conexión y recarga el detalle.'); }
            if (!response.ok || !json.ok) throw new Error(json.message || 'No se pudo completar la operación.');
            return json;
        }
        function setBusy(value, text) {
            busy = value; $('.sale-control').prop('disabled', value);
            $('#sale-status').text(value ? text || 'Guardando cambios…' : '');
            if (!value) {
                $('#sale-clear').prop('disabled', !cart || !cart.items.length);
                updatePayment();
            }
        }
        function updatePayment() {
            var raw = $('#sale-received').val(), valid = /^\d{1,8}(?:\.\d{1,2})?$/.test(raw || '');
            var received = valid ? Math.round(Number(raw) * 100) : 0, due = cart ? Math.round(Number(cart.total) * 100) : 0;
            $('#sale-change').val(valid && received >= due ? ((received-due)/100).toFixed(2) : '0.00');
            $('#sale-payment-hint').text(raw && (!valid || received < due) ? 'El importe recibido debe cubrir el total.' : '');
            $('#sale-checkout').prop('disabled', busy || !cart || !cart.items.length || !valid || received < due || cart.items.some(function(item){return item.problems.length;}));
        }
        $('#sale-received').on('input change',updatePayment);
        $('#sale-exact').on('click',function(){ if(cart) $('#sale-received').val(cart.total).trigger('input'); });
        async function showCompleted(sale) {
            lastSale = sale; $('#sale-last-pdf').prop('hidden', false); setCustomer(null); $('#sale-received').val('');
            render({items: [], units: 0, gross: '0.00', discount: '0.00', total: '0.00', revision: ''});
            try { await load(); } catch (refreshError) { notify('Venta registrada. Recarga antes de iniciar otra venta.', 'info'); }
            notify('Venta #' + lastSale.id + ' registrada'); window.FarmaciaPdf.open(lastSale.id);
        }
        function render(next) {
            cart = next; var html = '';
            cart.items.forEach(function (item) {
                html += '<tr data-line="' + item.id + '"><td><strong>' + escape(item.name) + '</strong><br><small class="text-muted">' + escape(item.code) + '</small>' + (item.problems.length ? '<br><span class="red">' + escape(item.problems.join(' · ')) + '</span>' : '') + '</td>' +
                    '<td>' + item.stock + '</td><td><input aria-label="Cantidad de ' + escape(item.name) + '" class="form-control input-sm sale-control sale-line-quantity input-small" type="number" min="1" step="1" value="' + item.quantity + '"></td>' +
                    '<td>' + item.price + '</td><td><input aria-label="Descuento total de ' + escape(item.name) + '" class="form-control input-sm sale-control sale-line-discount input-small" type="number" min="0" step="0.01" value="' + item.discount + '"></td><td><strong>' + item.total + '</strong></td><td><button type="button" class="btn btn-minier btn-danger sale-control sale-remove" aria-label="Quitar ' + escape(item.name) + '"><i class="fa fa-trash-o"></i></button></td></tr>';
            });
            $('#sale-line-body').html(html || '<tr><td colspan="7" class="center text-muted">El detalle está vacío. Busca un producto para comenzar.</td></tr>');
            $('#sale-line-count').text('(' + cart.items.length + ')'); $('#sale-units').text(cart.units + ' unidades');
            $('#sale-gross').text(cart.gross); $('#sale-discount').text(cart.discount); $('#sale-total').text(cart.total);
            setBusy(false);
        }
        async function load() { var json = await api('estado'); checkoutKey = json.checkout_key; render(json.cart); }
        async function mutate(action, data) {
            if (busy) return false;
            setBusy(true);
            try { var json = await api(action, data, true); checkoutKey = json.checkout_key; render(json.cart); return true; }
            catch (error) { await Swal.fire({icon: 'warning', title: 'Revisa la venta', text: error.message, confirmButtonText: 'Entendido'}); try { await load(); } catch (ignored) {} return false; }
            finally { setBusy(false); }
        }
        function setCustomer(value) {
            var option = value ? $('#sale-customer option[value="'+Number(value.id)+'"]') : $();
            customer = option.length ? {id:Number(option.val()),nombre:option.attr('data-name'),telefono:option.attr('data-phone'),direccion:option.attr('data-address')} : null;
            $('#sale-customer').val(customer ? customer.id : '').trigger('chosen:updated'); $('#sale-phone').val(customer ? customer.telefono : ''); $('#sale-address').val(customer ? customer.direccion : '');
            if (customer) sessionStorage.setItem(customerKey, JSON.stringify(customer)); else sessionStorage.removeItem(customerKey);
        }
        $('#sale-customer').chosen({width:'100%',allow_single_deselect:true,search_contains:true,no_results_text:'No se encontraron clientes:'}).on('change',function(){setCustomer(this.value?{id:this.value}:null);});
        $('#sale_customer_chosen .chosen-search input').attr('aria-label','Buscar cliente');
        try { setCustomer(JSON.parse(sessionStorage.getItem(customerKey) || 'null')); } catch (ignored) { setCustomer(null); }
        function selectProduct(item) { selected = item; $('#sale-product').val(item.descripcion); $('#sale-price').val(item.precio); $('#sale-product-hint').text('Stock disponible: ' + item.existencia + (item.vencimiento && item.vencimiento !== '0000-00-00' ? ' · Vence: ' + item.vencimiento : '')); $('#sale-quantity').val(1).trigger('focus').select(); }
        $('#sale-product').autocomplete({minLength: 1, delay: 140,
            source: async function (request, response) { try { var json = await api('buscar_productos', {q: request.term}); response(json.items.map(function (item) { return Object.assign({label: item.codigo + ' · ' + item.descripcion + ' · Stock: ' + item.existencia + ' · ' + item.precio, value: item.descripcion}, item); })); } catch (error) { response([]); notify(error.message, 'error'); } },
            select: function (event, ui) { event.preventDefault(); selectProduct(ui.item); }
        }).on('input', function () { selected = null; $('#sale-price').val(''); $('#sale-product-hint').text('Selecciona un resultado para agregarlo.'); }).on('keydown', async function (event) {
            if (event.key !== 'Enter' || selected || $(this).autocomplete('widget').find('.ui-state-focus').length) return;
            event.preventDefault(); var term = this.value.trim(); if (!term) return;
            try { var json = await api('buscar_productos', {q: term}); var exact = json.items.filter(function (item) { return item.codigo === term; });
                if (exact.length === 1 || json.items.length === 1) { $(this).autocomplete('close'); selectProduct(exact[0] || json.items[0]); }
                else notify(json.items.length ? 'Selecciona un producto de la lista.' : 'No hay productos disponibles con ese código o nombre.', 'info');
            } catch (error) { notify(error.message, 'error'); }
        });
        $('#sale-product-form').on('submit', async function (event) {
            event.preventDefault(); if (!selected) { notify('Selecciona un producto de la lista.', 'warning'); $('#sale-product').trigger('focus'); return; }
            if (await mutate('agregar', {product_id: selected.id, quantity: $('#sale-quantity').val()})) { selected = null; $('#sale-product,#sale-price').val(''); $('#sale-quantity').val(1); $('#sale-product-hint').text('Producto agregado. Puedes buscar el siguiente.'); $('#sale-product').trigger('focus'); }
        });
        $('#sale-line-body').on('keydown', 'input', function (event) { if (event.key === 'Enter') { event.preventDefault(); this.blur(); } });
        $('#sale-line-body').on('change', 'input', async function () {
            var row = $(this).closest('tr');
            var operation = mutate('actualizar', {line_id: row.data('line'), quantity: row.find('.sale-line-quantity').val(), discount: row.find('.sale-line-discount').val()});
            pendingChange = operation;
            await operation;
            if (pendingChange === operation) pendingChange = Promise.resolve(true);
        }).on('click', '.sale-remove', async function () { await mutate('quitar', {line_id: $(this).closest('tr').data('line')}); });
        $('#sale-clear').on('click', async function () {
            if (busy || !cart || !cart.items.length) return;
            var answer = await Swal.fire({icon: 'question', title: '¿Vaciar el detalle?', text: 'Se quitarán todos los productos de esta venta pendiente.', showCancelButton: true, confirmButtonText: 'Sí, vaciar', cancelButtonText: 'Conservar detalle'});
            if (answer.isConfirmed) await mutate('vaciar', {});
        });
        $('#sale-checkout').on('click', async function () {
            if (busy || !cart || !cart.items.length) return;
            if (!customer) { notify('Selecciona el cliente de esta venta.', 'warning'); $('#sale-customer').trigger('chosen:open'); return; }
            var answer = await Swal.fire({icon: 'question', title: 'Confirmar venta', text: customer.nombre + ' · ' + cart.units + ' unidades · Total: ' + cart.total + ' · Recibido: '+$('#sale-received').val()+' · Cambio: '+$('#sale-change').val(), showCancelButton: true, confirmButtonText: 'Registrar venta', cancelButtonText: 'Seguir editando'});
            if (!answer.isConfirmed || busy) return;
            var attemptKey = checkoutKey;
            setBusy(true, 'Registrando venta y actualizando existencias…');
            try {
                var json = await api('finalizar', {customer_id: customer.id, revision: cart.revision, checkout_key: attemptKey,received:$('#sale-received').val()}, true);
                await showCompleted(json.sale);
            } catch (error) {
                // PHP serializes requests for this session; this lookup waits for any ongoing checkout.
                var recovered = null;
                try { recovered = (await api('resultado', {checkout_key: attemptKey})).sale; } catch (ignored) {}
                if (recovered) await showCompleted(recovered);
                else {
                    await Swal.fire({icon: 'warning', title: 'Comprueba el resultado', text: error.message + ' Revisa el detalle o el historial antes de volver a confirmar.', confirmButtonText: 'Revisar detalle'});
                    try { await load(); } catch (ignored) {}
                }
            }
            finally { setBusy(false); }
        });
        $('#sale-last-pdf').on('click', function () { if (lastSale) window.FarmaciaPdf.open(lastSale.id); });
        $(document).on('keydown', async function (event) {
            if ($('.modal.in').length || Swal.isVisible()) return;
            if (event.key === 'F2') { event.preventDefault(); $('#sale-product').trigger('focus'); }
            if (event.key === 'F4') {
                event.preventDefault();
                if ($(document.activeElement).is('#sale-line-body input')) document.activeElement.blur();
                if (await pendingChange) $('#sale-checkout').trigger('click');
            }
        });
        setBusy(true, 'Cargando detalle guardado…');
        load().catch(function (error) { setBusy(false); $('#sale-status').text(error.message); notify(error.message, 'error'); });
    });
})(jQuery);
