# Ventas y reportes

La mejora comprende backend y frontend. Usa PHP 8, MySQL/InnoDB y los recursos
locales de Ace Admin existentes. La actualización de Chosen, cobro y bajas
lógicas requiere la migración aditiva descrita más abajo; ya está aplicada a
la base local. La zona horaria de estas operaciones es America/La_Paz.

## Flujo de venta

1. Seleccionar un cliente en Chosen, buscando por nombre o teléfono. Sus datos se completan al elegir
   un resultado; escribir un nombre libre no identifica a un cliente.
2. Buscar el producto por nombre o escanear su código y pulsar Enter. Elegir la
   cantidad y pulsar Enter o Agregar producto. Se ofrecen productos con stock y
   vigentes; una fecha cero se interpreta como producto sin fecha de vencimiento.
3. Editar cantidades y descuentos directamente en el detalle. Enter o salir del
   campo guarda el cambio. El descuento es un importe absoluto por línea, con
   dos decimales, no un porcentaje. Repetir el mismo descuento no lo acumula.
4. Introducir el importe recibido o pulsar Pago exacto. Cambio se calcula de
   inmediato; un importe insuficiente bloquea la confirmación y el servidor
   también lo rechaza. Recibido y cambio quedan guardados en la venta y el ticket.
5. Confirmar la venta con el resumen de cliente, unidades e importe. F2 lleva a
   la búsqueda de producto y F4 confirma, guardando primero la edición pendiente.
6. El comprobante se abre en un modal dentro de la pantalla. Permite imprimir,
   descargar, cerrar y reintentar si falla la carga. También se puede recuperar
   desde Último comprobante o desde el historial filtrado por fechas.

Agregar otra vez un producto suma sus unidades y recalcula cantidad por precio
unitario. Quitar una línea o vaciar el detalle requiere operaciones autenticadas;
vaciar pide confirmación. No se descuenta inventario mientras se edita el borrador.

El borrador pertenece al usuario, como en la base existente: varias pestañas de
la misma cuenta comparten ese detalle. El cliente seleccionado se conserva en
sessionStorage por cuenta y pestaña; se vuelve a validar en el servidor al cobrar.

## Integridad y acceso

`src/includes/SalesService.php` concentra las reglas. El servidor calcula los
importes con centavos enteros, lee el precio del catálogo y valida cantidades,
descuentos, cliente, vencimiento, stock acumulado y límites DECIMAL(10,2).

La confirmación crea cabecera, todas sus líneas, actualización de existencias y
limpieza del borrador en una sola transacción. Cualquier fallo revierte todos
esos cambios. Se bloquea la cuenta para serializar su borrador y los productos
en orden de ID para coordinar vendedores simultáneos. Una actualización
condicionada del stock también impide dejar existencias negativas.

La revisión enviada por el formulario debe coincidir con el detalle y los
precios/stock actuales. Si cambiaron, se recarga y se pide revisar y confirmar.
La clave de confirmación conserva las últimas diez ventas de la sesión; repetir
una petición devuelve el mismo comprobante. La consulta de resultado permite
recuperarlo si se pierde la respuesta HTTP. Esta protección tiene el alcance de
la sesión activa; el historial permite comprobar ventas después de cerrarla.

`src/venta_api.php` exige sesión, permiso `nueva_venta` y token CSRF en las
escrituras POST. Los GET consultan únicamente. Las antiguas mutaciones GET de
`ajax.php` están deshabilitadas. Sus editores CRUD conservan sus respuestas,
ahora con permisos y consultas preparadas; el cambio de contraseña exige CSRF.
Se conserva el formato de contraseña de la aplicación para mantener compatibilidad.

El PDF deriva el cliente desde la venta guardada, ignorando el antiguo parámetro
de cliente. Exige permiso `ventas`, o que sea una venta propia de alguien con
`nueva_venta`. No basta conocer el número de comprobante.

El ticket utiliza Courier y Courier Bold, como un comprobante de máquina de
escribir: etiquetas y títulos en negrita, valores normales y texto/líneas negros
sobre papel blanco. Los nombres largos se ajustan sin justificar y cada producto
se mantiene junto a su cantidad, importe y descuento al cambiar de página.

## Reportes

El menú Reportes utiliza permisos ya existentes:

| Vista | Permiso |
| --- | --- |
| Ventas, productos vendidos, vendedores y sus CSV | `ventas` |
| Inventario y exportación de alertas | `productos` |
| Ambas vistas para el administrador ID 1 | Acceso administrativo existente |

Ventas ofrece número de operaciones, importe neto, ticket promedio, unidades y
descuentos. Incluye desglose diario, veinte productos más vendidos por unidades
y resumen por vendedor. El período predeterminado es el mes actual; las fechas
se validan y permiten hasta 366 días. Los límites incluyen todo el último día.
Las cabeceras se agregan por separado del detalle para no multiplicar los totales.

Inventario muestra productos sin stock, stock igual o menor a diez, vencidos,
próximos a vencer en 30/60/90/180 días y valor del stock a precio de venta.
Es una fotografía actual, independiente del período de ventas. No se calculan
utilidad ni costo porque la base no registra precios de compra.

Cada reporte lee sus consultas dentro de una misma instantánea consistente.
Las cuatro vistas ofrecen Previsualizar PDF y Descargar PDF carta, además del
CSV. El PDF respeta el período consultado o el horizonte de vencimientos, los
mismos permisos y el alcance de filas de cada vista. Usa papel carta vertical
(215,9 × 279,4 mm; 612 × 792 puntos), indicadores, filtros, fecha de generación,
cabeceras repetidas y numeración de páginas. Un reporte vacío también se puede
previsualizar y descargar. Los nombres largos se ajustan dentro de sus celdas.

El visor compartido permite Expandir altura hasta ocupar toda la altura de la
ventana, Restaurar altura, imprimir, descargar y reintentar. Cerrar restablece
su tamaño y libera el PDF. En móvil conserva los botones dentro de la ventana.
La descarga y la vista previa se generan desde `src/pdf/reportes.php`, con
validación de sesión, tipo, permiso y filtros; no dependen de datos enviados por
la tabla del navegador. `src/pdf/report-document.php` construye el documento.

Los CSV incluyen UTF-8/BOM y neutralizan fórmulas en celdas de texto. Las
exportaciones respetan el filtro y alcance de su vista: diario, top 20,
vendedores o hasta 1.000 alertas. El historial también limita a 1.000 ventas
recientes del período y muestra cinco filas por página inicialmente.

Los datos históricos se respetan. Se detectó una venta existente de 65.00 sin
detalle: el reporte incluye su importe y advierte que faltan unidades, productos
y descuentos. El comprobante explica esa ausencia. No se inventaron ni
reconstruyeron sus líneas. Los nombres del catálogo/cliente se consultan desde
las tablas existentes; el esquema original no conserva una copia histórica de
esos nombres. Los importes de ventas nuevas sí se guardan en sus líneas.

## Chosen, calendarios y bajas lógicas

Chosen y Bootstrap Datepicker 1.6.0 se copian sin cambios desde
`ace-master/assets`, siguiendo `form-elements.html`. Ace proporciona sus
estilos e iconos. Chosen filtra los clientes activos por nombre o teléfono;
los datos de contacto se toman de la opción seleccionada. Los calendarios
se muestran en español para vencimientos, historial y rangos de reportes,
con formato ISO `yyyy-mm-dd` y validación del servidor.

Las doce tablas tienen `activo` y `eliminado_en`. Las seis acciones antiguas
de eliminación ahora requieren POST, sesión, permiso y CSRF, y realizan
`UPDATE activo=0`. No borran filas. Tampoco se borran líneas al vaciar,
quitar o confirmar un borrador, ni asignaciones al revocar permisos.
Los catálogos, búsquedas y estadísticas operativas excluyen inactivos; las
ventas y tickets históricos conservan sus referencias a clientes, productos
y vendedores desactivados. Desactivar un tipo, presentación o laboratorio
no desactiva automáticamente sus productos. No se permite desactivar al
administrador ID 1 ni la propia cuenta. Una cuenta inactiva pierde acceso
también en una sesión que ya estaba abierta.

La migración agrega `importe_recibido` y `cambio` a ventas, elimina la
actualización automática de su fecha y cambia los FK con borrado en cascada
a RESTRICT. Los cobros anteriores mantienen ambos campos NULL; no se inventa
el efectivo recibido para ventas históricas. No hay sentencias de borrado
físico en el código de ejecución de la aplicación.

En otra instalación existente, respaldar primero y ejecutar:

```powershell
C:/xampp/php/php.exe tools/migrate-business.php --apply
```

La migración es repetible y conserva los registros. La copia previa de esta
instalación está en `output/backups/before-logical-deletion.sql`, excluida de Git.
Para una instalación nueva, `v_farmacia.sql` ya contiene el esquema actualizado.

## Archivos y verificación

- `includes/app.php`, `SalesService.php`, `ReportService.php`: soporte, reglas y consultas.
- `ventas.php`, `venta_api.php`, `assets/js/custom/sales.js`: pantalla y API.
- `lista_ventas.php`, `reportes.php`: historial, filtros, indicadores y CSV.
- `pdf/generar.php`, `pdf/receipt.php`: autorización y construcción del comprobante.
- `assets/js/custom/pdf-viewer.js`: modal compartido de PDF.

Desde la raíz del proyecto:

```powershell
C:/xampp/php/php.exe tools/test-sales.php
C:/xampp/php/php.exe tools/test-receipt.php
C:/xampp/php/php.exe tools/test-report-pdf.php
C:/xampp/php/php.exe tools/verify-frontend.php
node --check assets/js/custom/sales.js
node --check assets/js/custom/pdf-viewer.js
npx --yes --package @playwright/cli playwright-cli -s=farmacia run-code --filename tools/qa-sales-ui.js
npx --yes --package @playwright/cli playwright-cli -s=farmacia run-code --filename tools/qa-reports.js
npx --yes --package @playwright/cli playwright-cli -s=farmacia run-code --filename tools/qa-report-pdf.js
npx --yes --package @playwright/cli playwright-cli -s=farmacia run-code --filename tools/qa-frontend.js
```

El test de negocio necesita MySQL local de XAMPP. Crea una base aleatoria
`farmacia_qa_<12 hex>`, importa allí el esquema, prueba y elimina únicamente esa
base. Incluye 92 verificaciones: aritmética, restricciones, aislamiento entre
usuarios, rollback forzado, reportes, permisos, API HTTP con CSRF, repetición de
confirmación, recuperación, recibido/cambio, ticket tras desactivar su cliente,
bajas lógicas, revocación sin borrado y dos vendedores compitiendo por las últimas unidades.
Incluye los cuatro PDF carta, filtros, reportes vacíos y permisos independientes
para exportar ventas e inventario. Las pruebas de render de reportes cubren once
páginas con datos extensos y verifican tamaño carta, ajustes y cabeceras. La
prueba de navegador comprueba expansión/restauración en laptop y móvil,
descargas, filtros, reintento y ausencia de pestañas nuevas.
El servidor HTTP de prueba usa una copia temporal de la API y esa base aislada.

Las pruebas de navegador interceptan todas las escrituras de venta para simular
fallos de stock, conexión y PDF. Los reportes y el comprobante histórico se leen
de la base local; no se crean ventas ni se alteran borradores reales. Se revisaron
39 combinaciones de módulo/tamaño sin desbordamientos, errores JavaScript ni
recursos fallidos. El comprobante real se renderizó y revisó; una fixture de
30 productos extensos, descuentos y totales se revisó en sus cinco páginas.

Los artefactos de revisión están en `output/playwright/` y `output/pdf/`, ignorados
por Git. El verificador de frontend protege los contratos de campos y eventos
CRUD, comprueba sintaxis PHP y detecta borrado físico en la aplicación. Los
cambios de negocio, esquema y acceso forman parte de este alcance autorizado.
