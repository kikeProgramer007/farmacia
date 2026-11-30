# Instalador y actualizaciones

## 1. Generar el instalador (.exe)

**Requisitos (una sola vez):** Node 22 e Inno Setup 6 o 7.

1. Cierra el sistema en modo desarrollo (`npm run dev` y `npm run start:dev`, con Ctrl+C).
2. En PowerShell:
   ```powershell
   cd C:\xampp\htdocs\farmacia
   powershell -ExecutionPolicy Bypass -File instalador\empaquetar.ps1 -Version 2.1.0
   ```
   Agrega `-SinPruebas` si ya corriste las pruebas.
3. Resultado: `instalador\salida\FarmaciaSetup-2.1.0.exe`. El código va ofuscado.
4. Guarda una copia de cada `.exe` entregado (ej: `D:\Entregas\Farmacia\2.1.0\`).
   Te sirve para volver atrás si una actualización falla.

## 2. Instalar en la PC del cliente

- Ejecuta el `.exe` como administrador.
- Primer ingreso: `admin` / `CambiaEsta123`. Cámbiala enseguida.
- Para entrar desde otras PCs: `http://NOMBRE-PC:3000`. Si el puerto 3000 está ocupado por otro programa, el instalador elige otro libre (3080, 3081…). Las direcciones exactas quedan en `C:\ProgramData\Farmacia\COMO-ENTRAR.txt`.

## 3. Sacar una versión nueva (sistema ya en producción)

### En tu PC

1. **Haz los cambios y pruébalos.** Si cambias la base de datos, edita `schema.prisma` y crea una migración:
   ```
   cd backend
   npx prisma migrate dev --name descripcion_del_cambio
   ```
   - Nunca edites ni borres una migración que ya se entregó a un cliente. Cada cambio va en una migración nueva.
   - Prefiere cambios que agregan (tablas o columnas nuevas, con valor por defecto). Evita renombrar o borrar columnas con datos.
2. **Corre las pruebas:** `npm run test:e2e` en `backend`.
3. **(Recomendado) Prueba la actualización con una copia de la base del cliente.** Pídele un respaldo de `C:\ProgramData\Farmacia\respaldos`, cópialo a tu PC y ejecuta:
   ```
   cd backend
   npm run build
   $env:DATABASE_URL="file:C:/ruta/copia-cliente.db"; npm run preparar-base
   ```
   Si aplica las migraciones sin error, la actualización es segura.
4. **Sube la versión:** `2.1.0` → `2.1.1` para correcciones, `2.2.0` para funciones nuevas.
5. **Haz el commit y marca la versión:**
   ```
   git commit -am "v2.1.1: descripción"
   git tag v2.1.1
   git push origin v2-node-react --tags
   ```
6. **Genera el instalador:** `empaquetar.ps1 -Version 2.1.1`.

### En la PC del cliente

1. Avisa que no vendan durante unos minutos.
2. Ejecuta el `.exe` nuevo como administrador, encima del anterior. No hace falta desinstalar. El instalador:
   - detiene el servicio,
   - guarda un respaldo `respaldos\antes-de-actualizar_<fecha>.db`,
   - aplica solo las migraciones nuevas (los datos se conservan),
   - vuelve a iniciar el servicio.
3. En cada PC, recarga el navegador con **Ctrl+F5**.
4. Verifica: ingresa, abre una venta y revisa un reporte.

> No cambies el `AppId` de `instalador\farmacia.iss`: es lo que permite instalar encima de la versión anterior.

## 4. Si la actualización falla (volver atrás)

1. Revisa los registros en `C:\ProgramData\Farmacia\logs`: `instalacion.log` y `farmacia.log`.
2. Para volver a la versión anterior:
   1. Servicios de Windows → "Sistema de Farmacia" → **Detener**.
   2. Copia `respaldos\antes-de-actualizar_<fecha>.db` sobre `C:\ProgramData\Farmacia\farmacia.db`.
   3. Borra `farmacia.db-wal` y `farmacia.db-shm` si existen.
   4. Ejecuta el `.exe` de la **versión anterior**.

## 5. Desinstalar

Configuración → Aplicaciones → "Sistema de Farmacia" → Desinstalar.

- Se quitan el servicio, la regla del firewall, los archivos del programa y los accesos directos.
- Los datos quedan en `C:\ProgramData\Farmacia`. Para dejar la PC limpia, borra esa carpeta a mano.
