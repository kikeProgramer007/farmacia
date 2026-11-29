#Requires -Version 5.1
#Requires -RunAsAdministrator
<#
  Configura el Sistema de Farmacia en la PC del cliente. Lo ejecuta el instalador
  (también sirve para reparar o actualizar: se puede correr las veces que haga falta).

  - Datos (base, respaldos, registros y configuración): C:\ProgramData\Farmacia
  - Servicio de Windows "Farmacia": arranca solo al encender la PC
  - Firewall: abre el puerto para que entren las otras PCs de la red
#>
param(
  [string]$Datos = "$env:ProgramData\Farmacia",
  [int]$Puerto = 3000
)
$ErrorActionPreference = 'Stop'
$App = $PSScriptRoot
$Node = Join-Path $App 'node\node.exe'
$Nssm = Join-Path $App 'nssm.exe'
$Main = Join-Path $App 'app\backend\dist\main.js'
$Servicio = 'Farmacia'

New-Item -ItemType Directory -Force $Datos, "$Datos\logs", "$Datos\respaldos" | Out-Null
Start-Transcript -Path "$Datos\logs\instalacion.log" -Append | Out-Null
try {
  # 1) Configuración (.env): se crea una sola vez con una clave secreta propia de esta instalación.
  $env_ = Join-Path $Datos '.env'
  if (-not (Test-Path $env_)) {
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secreto = [Convert]::ToBase64String($bytes)
    $ruta = $Datos -replace '\\', '/'
    $lineas = @(
      "PORT=$Puerto",
      "DATABASE_URL=`"file:$ruta/farmacia.db`"",
      "JWT_SECRET=`"$secreto`"",
      "SEED_ADMIN_PASSWORD=`"CambiaEsta123`"",
      "SWAGGER=false",
      "TRUST_PROXY=false",
      "RESPALDOS_DIR=`"$ruta/respaldos`"",
      "RESPALDOS_CONSERVAR=30"
    )
    [IO.File]::WriteAllLines($env_, $lineas, (New-Object Text.UTF8Encoding $false))
    Write-Host 'Configuración creada.'
  }

  # 2) Detener el servicio si ya existe (actualización)
  if (Get-Service $Servicio -ErrorAction SilentlyContinue) {
    Stop-Service $Servicio -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
  }

  # 3) Base de datos: crea o actualiza las tablas y carga los datos iniciales.
  #    Antes de actualizar, una copia de seguridad.
  $db = Join-Path $Datos 'farmacia.db'
  if (Test-Path $db) {
    Copy-Item $db (Join-Path $Datos ("respaldos\antes-de-actualizar_{0:yyyy-MM-dd_HHmmss}.db" -f (Get-Date)))
  }
  Push-Location $Datos
  try {
    & $Node (Join-Path $App 'app\backend\dist\instalacion\preparar-base.js')
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar la base de datos.' }
  } finally { Pop-Location }

  # 4) Servicio de Windows con NSSM (se reinicia solo si se cae)
  if (-not (Get-Service $Servicio -ErrorAction SilentlyContinue)) {
    & $Nssm install $Servicio $Node "`"$Main`"" | Out-Null
  }
  & $Nssm set $Servicio Application $Node | Out-Null
  & $Nssm set $Servicio AppParameters "`"$Main`"" | Out-Null
  & $Nssm set $Servicio AppDirectory $Datos | Out-Null
  & $Nssm set $Servicio DisplayName 'Sistema de Farmacia' | Out-Null
  & $Nssm set $Servicio Description 'Servidor del Sistema de Farmacia (ventas, inventario y reportes).' | Out-Null
  & $Nssm set $Servicio Start SERVICE_AUTO_START | Out-Null
  & $Nssm set $Servicio AppStdout "$Datos\logs\farmacia.log" | Out-Null
  & $Nssm set $Servicio AppStderr "$Datos\logs\farmacia.log" | Out-Null
  & $Nssm set $Servicio AppRotateFiles 1 | Out-Null
  & $Nssm set $Servicio AppRotateBytes 5000000 | Out-Null
  & $Nssm set $Servicio AppExit Default Restart | Out-Null
  & $Nssm set $Servicio AppRestartDelay 3000 | Out-Null
  Start-Service $Servicio

  # 5) Firewall: permitir que entren las otras PCs de la red local (no desde internet)
  if (-not (Get-NetFirewallRule -DisplayName 'Sistema de Farmacia' -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName 'Sistema de Farmacia' -Direction Inbound -Protocol TCP -LocalPort $Puerto -Action Allow -Profile Domain, Private | Out-Null
  }

  # 6) Esperar a que responda
  $listo = $false
  for ($i = 0; $i -lt 30 -and -not $listo; $i++) {
    try { $listo = (Invoke-WebRequest "http://localhost:$Puerto/api/salud" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $listo) { throw "El servicio no respondió. Revisa $Datos\logs\farmacia.log" }

  # 7) Cómo entrar desde las otras PCs
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { $_.IPAddress }
  $texto = @(
    'SISTEMA DE FARMACIA - CÓMO ENTRAR',
    '',
    "En esta PC:            http://localhost:$Puerto",
    "Desde otras PCs:       http://$($env:COMPUTERNAME):$Puerto"
  ) + ($ips | ForEach-Object { "                       http://${_}:$Puerto" }) + @(
    '',
    'Primer ingreso: usuario admin / contraseña CambiaEsta123 (cámbiala en el menú del usuario).',
    "Respaldos diarios: $Datos\respaldos"
  )
  [IO.File]::WriteAllLines((Join-Path $Datos 'COMO-ENTRAR.txt'), $texto, (New-Object Text.UTF8Encoding $true))
  $texto | ForEach-Object { Write-Host $_ }
} finally {
  Stop-Transcript | Out-Null
}
