# Sistema-de-Farmacia-Php-y-Mysql-Gratis
Panel de Admistración del sistema de farmacia en Php 8 y Mysql

![farmacia](https://user-images.githubusercontent.com/86984317/194652455-97bbee1e-0479-41db-8ee6-f07c69bdbfef.PNG)

Interfaz actual: Ace Admin 1.4.0, integrada desde los recursos locales de `ace-master`.
Estilos propios, fondos farmacéuticos existentes y recursos sin CDN.

Consulta [la documentación del frontend](docs/frontend-ace.md) para las dependencias,
los archivos de presentación y los comandos de verificación.

El flujo de venta incluye cantidades y descuentos editables, validación de
existencias/vencimientos, confirmación transaccional y comprobantes PDF en modal.
El módulo Reportes ofrece ventas, vendedores, productos e inventario con filtros
y exportación CSV y PDF tamaño carta con vista previa en modal ampliable.
Consulta [ventas y reportes](docs/sales-reports.md) para sus
reglas, permisos y pruebas. Incluye Chosen para clientes, calendarios Ace,
importe recibido/cambio en el ticket y bajas lógicas. En bases existentes se
debe aplicar `tools/migrate-business.php --apply` tras respaldar; la base local
ya está actualizada y el SQL de instalación nueva también incluye estos campos.

La versión anterior utilizaba Material Dashboard:
https://github.com/creativetimofficial/material-dashboard
