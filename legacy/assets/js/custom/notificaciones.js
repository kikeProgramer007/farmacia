/* Present the existing PHP messages with SweetAlert2; keep backend validation intact. */
(function () {
    'use strict';
    function showServerNotifications() {
        if (!window.Swal) return; // Keep the original inline alert if the library is unavailable.
        var messages = [];
        document.querySelectorAll('.page-content .alert, .login-box .alert').forEach(function (alert) {
            var copy = alert.cloneNode(true);
            copy.querySelectorAll('button, .close').forEach(function (button) { button.remove(); });
            var message = copy.textContent.replace(/\s+/g, ' ').trim();
            if (!message) return;
            var icon = alert.classList.contains('alert-success') ? 'success' :
                alert.classList.contains('alert-danger') ? 'error' :
                alert.classList.contains('alert-warning') ? 'warning' : 'info';
            messages.push({ icon: icon, message: message });
            alert.remove();
        });
        // Queue messages so one response cannot hide another validation message.
        messages.reduce(function (previous, item) {
            return previous.then(function () {
                var success = item.icon === 'success';
                return Swal.fire({
                    icon: item.icon,
                    title: success ? item.message : item.icon === 'warning' ? 'Revisa los datos' : item.icon === 'error' ? 'No se pudo completar' : 'Información',
                    text: success ? undefined : item.message,
                    toast: success,
                    position: success ? 'top-end' : 'center',
                    showConfirmButton: !success,
                    confirmButtonText: 'Entendido',
                    showCloseButton: true,
                    closeButtonAriaLabel: 'Cerrar notificación',
                    timer: success ? 5000 : undefined,
                    timerProgressBar: success,
                    customClass: { popup: success ? 'pharmacy-notification' : 'pharmacy-feedback' },
                    didOpen: function (popup) {
                        if (success) {
                            popup.addEventListener('mouseenter', Swal.stopTimer);
                            popup.addEventListener('mouseleave', Swal.resumeTimer);
                        }
                    }
                });
            });
        }, Promise.resolve());
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showServerNotifications);
    else showServerNotifications();
})();
