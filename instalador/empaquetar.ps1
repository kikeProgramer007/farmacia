#Requires -Version 5.1
<#
  Arma el instalador del Sistema de Farmacia (FarmaciaSetup-x.y.z.exe).
  Se ejecuta en TU PC de desarrollo (Windows), no en la del cliente:

    powershell -ExecutionPolicy Bypass -File instalador\empaquetar.ps1

  Requisitos: Node 22 (el mismo que se empaqueta), npm 11 e Inno Setup 6 (https://jrsoftware.org/isdl.php).
  Resultado: instalador\salida\FarmaciaSetup-<versión>.exe
#>
param(
  [string]$Version = '2.0.0',
  [switch]$SinPruebas
)
$ErrorActionPreference = 'Stop'
$Raiz = Split-Path -Parent $PSScriptRoot
$Salida = Join-Path $PSScriptRoot 'salida'
$Paquete = Join-Path $Salida 'Farmacia'
$Herramientas = Join-Path $PSScriptRoot 'herramientas'

function Paso([string]$texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }
function Ejecutar([string]$carpeta, [string]$programa, [string[]]$argumentos) {
  Push-Location $carpeta
  try {
    & $programa @argumentos
    if ($LASTEXITCODE -ne 0) { throw "Falló: $programa $($argumentos -join ' ') (en $carpeta)" }
  } finally { Pop-Location }
}

Paso 'Verificando herramientas'
$nodeExe = (Get-Command node -ErrorAction Stop).Source
Write-Host "Node $(& node -v) en $nodeExe"
$iscc = @(
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { Write-Warning 'No se encontró Inno Setup 6: se armará la carpeta, pero no el .exe.' }

Paso 'Compilando frontend'
Ejecutar "$Raiz\frontend" 'npm' @('ci')
Ejecutar "$Raiz\frontend" 'npm' @('run', 'build')

Paso 'Compilando backend'
Ejecutar "$Raiz\backend" 'npm' @('ci')
Ejecutar "$Raiz\backend" 'npx' @('prisma', 'generate')
Ejecutar "$Raiz\backend" 'npm' @('run', 'build')
if (-not $SinPruebas) {
  Paso 'Ejecutando pruebas automáticas'
  Ejecutar "$Raiz\backend" 'npm' @('run', 'test:e2e')
}

Paso 'Armando la carpeta del paquete'
if (Test-Path $Paquete) { Remove-Item $Paquete -Recurse -Force }
$backend = "$Paquete\app\backend"
New-Item -ItemType Directory -Force "$backend\prisma", "$Paquete\app\frontend", "$Paquete\node" | Out-Null
Copy-Item "$Raiz\backend\dist" "$backend\dist" -Recurse
Copy-Item "$Raiz\backend\prisma\migrations" "$backend\prisma\migrations" -Recurse
Copy-Item "$Raiz\backend\package.json", "$Raiz\backend\package-lock.json" $backend
Copy-Item "$Raiz\frontend\dist" "$Paquete\app\frontend\dist" -Recurse
# Solo las dependencias de producción (incluye el binario de better-sqlite3 para este Node)
Ejecutar $backend 'npm' @('ci', '--omit=dev')
# El mismo node.exe con el que se compiló: así el binario de SQLite coincide.
Copy-Item $nodeExe "$Paquete\node\node.exe"

Paso 'NSSM (para instalar el sistema como servicio de Windows)'
$nssm = Join-Path $Herramientas 'nssm.exe'
if (-not (Test-Path $nssm)) {
  New-Item -ItemType Directory -Force $Herramientas | Out-Null
  $zip = Join-Path $env:TEMP 'nssm-2.24.zip'
  Invoke-WebRequest 'https://nssm.cc/release/nssm-2.24.zip' -OutFile $zip -UseBasicParsing
  Expand-Archive $zip -DestinationPath "$env:TEMP\nssm" -Force
  Copy-Item "$env:TEMP\nssm\nssm-2.24\win64\nssm.exe" $nssm
}
Copy-Item $nssm $Paquete
Copy-Item "$PSScriptRoot\instalar.ps1", "$PSScriptRoot\desinstalar.ps1", "$PSScriptRoot\abrir-farmacia.cmd", "$PSScriptRoot\LEEME.txt", "$PSScriptRoot\recursos\farmacia.ico" $Paquete
Set-Content "$Paquete\version.txt" $Version

if ($iscc) {
  Paso 'Generando el instalador'
  & $iscc "/DVersion=$Version" "$PSScriptRoot\farmacia.iss"
  if ($LASTEXITCODE -ne 0) { throw 'Inno Setup no pudo generar el instalador.' }
  Write-Host "`nListo: $Salida\FarmaciaSetup-$Version.exe" -ForegroundColor Green
} else {
  Write-Host "`nListo: carpeta $Paquete (instala Inno Setup 6 para generar el .exe)" -ForegroundColor Yellow
}
