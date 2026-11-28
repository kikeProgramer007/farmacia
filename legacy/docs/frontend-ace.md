# Interfaz de farmacia con Ace Admin

> Este documento registra la migración inicial de presentación. Después se
> autorizó mejorar la capa de negocio de ventas y reportes. Las referencias a
> conservar intactos el detalle, AJAX, gráficos y PDF describen aquella primera
> etapa; el alcance y comportamiento actuales están en [ventas y reportes](sales-reports.md).

## Auditoría e integración

El proyecto original usaba Material Dashboard con Bootstrap 4.5.3, jQuery 3.6,
Font Awesome mediante `all.min.js`, DataTables, jQuery UI, SweetAlert2 y Chart.js.
Los módulos comparten `src/includes/header.php` y `footer.php`. Los formularios
PHP mezclan presentación y consultas; los eventos de edición, autocompletado,
detalle, descuentos, totales y cambio de contraseña están en `assets/js/funciones.js`.

La plantilla local es Ace 1.4.0 con Bootstrap 3.3.6 y Font Awesome 4.5.0.
Su Bootstrap rechaza jQuery 3: se utiliza una sola copia de jQuery 2.1.4 de la
misma plantilla. Por prioridad explícita a los recursos de Ace, se utilizan
DataTables 1.10.11, su adaptador Bootstrap y jQuery UI 1.11.4 de `ace-master`.
Se incorpora `ace-elements.min.js` para el desplazamiento del menú fijo.
SweetAlert2 y Chart.js siguen siendo necesarios para las funciones existentes;
no tienen un reemplazo equivalente dentro de la plantilla local. Material
Dashboard, Bootstrap 4, jQuery 3.6, los DataTables/jQuery UI anteriores y el
cargador de iconos anterior quedan descartados de las cargas activas.

Los recursos necesarios se copian sin modificar a `assets/vendor/ace/`.
`ace-master/` permanece intacto. No se cargan fuentes ni traducciones desde CDN.
La tipografía utiliza fuentes del sistema y los iconos usan las fuentes locales.
El fondo original `assets/img/sidebar.jpg` se conserva en el acceso. El menú
utiliza ahora el acabado gris de la referencia solicitada.

El layout autenticado usa siempre `skin-3`, `navbar-fixed-top` y `sidebar-fixed`.
Estas clases se generan desde la cabecera compartida, sin depender del navegador
ni de ajustes guardados. Navbar y sidebar permanecen fijos; los breadcrumbs se
desplazan con el contenido, como en la referencia. En móvil el menú se abre bajo
la navbar fija y permite recorrer las opciones dentro del alto disponible.

## Presentación

El modo compacto es el predeterminado en todos los módulos. Se utilizan las
clases originales `input-sm`, `form-group-sm`, `btn-sm`, `btn-minier` (acciones
de filas), `table-condensed`, `widget-header-small`, `widget-title`,
`widget-main padding-8`, `pagination-sm` y las utilidades de margen de Ace.
Se retiraron del CSS propio los altos y rellenos grandes que anulaban esas
clases. El encabezado utiliza el título y el subtítulo en línea del layout
original; no se comprime la página con zoom, transformaciones ni CSS de escala.

Los paneles consecutivos, las tarjetas del resumen y los bloques del detalle de
venta tienen una separación mínima de 8 px mediante `space-4` de Ace. Registrar
y Nuevo comparten `btn-sm input-small`, sin mezclar `btn-white` (que cambia el
grosor del borde y la altura). Ambos miden 90 px de ancho y aproximadamente
34 px de alto en los formularios, usando las clases nativas de Ace.

Las tablas muestran cinco registros inicialmente, con selector de 5, 10, 25,
50 o 100. El resumen usa `infobox` de Ace. Los gráficos usan la opción nativa
`Chart.overrides.pie/doughnut.aspectRatio` de Chart.js 3.4.1; sus datos y consultas
no cambian.

- `src/includes/header.php`: navbar, cuenta autenticada, navegación activa,
  breadcrumbs y encabezados. Los metadatos de páginas son solo de presentación.
- `src/includes/footer.php`: pie, modal de contraseña y orden de scripts.
- `assets/css/custom/farmacia.css`: estilos compartidos y adaptación responsiva.
- `assets/js/custom/farmacia.js`: idioma de tablas, accesibilidad, foco y navegación.
- `assets/js/custom/notificaciones.js`: presenta los mensajes PHP existentes con
  SweetAlert2. Los éxitos se muestran como toast con cierre y pausa al pasar el
  cursor; las advertencias y errores requieren confirmación. El texto se extrae
  como contenido seguro, sin modificar validaciones ni respuestas del backend.
- Módulos PHP: widgets Ace, etiquetas, títulos, distribución y acciones.
- `index.php`: acceso con el formulario y procesamiento originales.
- `assets/js/funciones.js`: únicamente se retira la URL de idioma externo y se
  adapta el icono de eliminación a Font Awesome 4; los procesos permanecen iguales.

Los botones de Registrar/Modificar conservan el elemento input porque los
editores existentes actualizan su texto mediante `.val()`. Los nombres, IDs,
destinos de formularios y atributos de eventos permanecen disponibles.
La fila de total de ventas conserva dos celdas: el cálculo original escribe
en la segunda; los `colspan` solo alinean visualmente la cifra.

Los controles de permisos de cada módulo, las sesiones y las redirecciones
son los originales. El menú conserva los destinos que ya mostraba el sistema;
no añade consultas para filtrar enlaces. No se cambian las reglas de acceso.
No se modifican conexión, SQL, endpoints, eliminaciones ni generación de PDF.

## Verificación

Ejecutar desde la raíz con el PHP de XAMPP:

```powershell
C:/xampp/php/php.exe tools/verify-frontend.php
node --check assets/js/custom/farmacia.js
node --check assets/js/funciones.js
```

El verificador compara los tokens PHP de cada módulo con HEAD (ignorando HTML
y espacios), comprueba el bloque de autenticación y los archivos de backend.
También compara los controles y contratos de formularios para detectar cambios
accidentales de campos, acciones y eventos. Los includes de presentación se
revisan por separado porque contienen nuevos metadatos visuales.

Las capturas y el informe de navegación se guardan en `output/playwright/`.
Las pruebas visuales no necesitan registrar ventas, modificar contraseñas ni
eliminar registros de la base de datos real.

### Resultado de la validación local (20 de octubre de 2026)

- PHP 8.0.30: sintaxis correcta y comparaciones de preservación aprobadas.
- Playwright: 12 pantallas a 1440, 768 y 390 píxeles; 36 comprobaciones sin
  desbordamientos de página, errores de JavaScript, scripts duplicados ni
  respuestas fallidas de recursos. Comprobación adicional a 320 píxeles aprobada.
- Edición de producto por AJAX sin guardar, reinicio del formulario, búsqueda,
  tamaño de página, confirmación de eliminación cancelada, menú colapsable,
  menú móvil con Escape y modal de contraseña con foco: correctos.
- Autocompletado real de cliente y producto: correcto. En la prueba del detalle
  se interceptan todas las escrituras; subtotal 26, total 26.00, respuesta de
  descuento reflejada en 24.00 y total vacío 0.00. No se registra una venta real.
- Login: acceso con la cuenta de demostración local, validación de campos vacíos,
  cierre de alerta y presentación móvil verificados.

Los scripts de navegador son `tools/qa-frontend.js` y `tools/qa-sales-ui.js`.
Se ejecutan en una sesión local autenticada mediante Playwright CLI, por ejemplo:

```powershell
npx --yes --package @playwright/cli playwright-cli -s=farmacia run-code --filename tools/qa-frontend.js
npx --yes --package @playwright/cli playwright-cli -s=farmacia run-code --filename tools/qa-sales-ui.js
```

La densidad se revisa con `tools/qa-compact.js`: los doce módulos con los datos
locales caben sin desplazamiento de página en 1366 × 768 y 1280 × 720. Una
prueba de Productos con cinco filas añadidas solo en el navegador deja la tabla
y su paginación dentro del alto de 768 píxeles (borde inferior a 737 píxeles).
Con más filas visibles o un detalle de venta largo se mantiene el desplazamiento
normal; no se ocultan componentes ni se recortan registros.

### Incidencia previa fuera del alcance del frontend

La migración inicial conservó un fallo de Productos que consultaba permisos
antes de comprobar la sesión. La actualización posterior de bajas lógicas lo
corrige usando `app_page()` al inicio de los módulos CRUD. También impide que
una cuenta desactivada continúe operando con una sesión ya abierta.

No se han probado escrituras CRUD, contraseñas o ventas contra la base real.
Su lógica se conserva mediante comparación de código; las operaciones del
detalle se verificaron con respuestas interceptadas en el navegador.
