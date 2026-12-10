; Instalador del Sistema de Farmacia (Inno Setup 6).
; No se compila a mano: lo hace empaquetar.ps1 después de armar la carpeta salida\Farmacia.

#define MiApp "Sistema de Farmacia"
#ifndef Version
  #define Version "2.0.0"
#endif

[Setup]
AppId={{B6C1E3A2-5F4D-4C8B-9A7E-2D1F0C3B4A59}
AppName={#MiApp}
AppVersion={#Version}
AppPublisher=Bitsys
DefaultDirName={autopf}\Farmacia
DisableProgramGroupPage=yes
OutputDir=salida
OutputBaseFilename=FarmaciaSetup-{#Version}
SetupIconFile=recursos\farmacia.ico
; Pantalla "Acuerdo de licencia": hay que aceptar los términos para continuar.
LicenseFile=recursos\terminos-y-condiciones.txt
UninstallDisplayIcon={app}\farmacia.ico
Compression=lzma2/max
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Files]
Source: "salida\Farmacia\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{commondesktop}\Farmacia"; Filename: "{app}\abrir-farmacia.cmd"; IconFilename: "{app}\farmacia.ico"
Name: "{commonprograms}\Farmacia"; Filename: "{app}\abrir-farmacia.cmd"; IconFilename: "{app}\farmacia.ico"
Name: "{commonprograms}\Farmacia - Cómo entrar desde otras PCs"; Filename: "{commonappdata}\Farmacia\COMO-ENTRAR.txt"

[Run]
Filename: "{app}\abrir-farmacia.cmd"; Description: "Abrir el Sistema de Farmacia"; Flags: postinstall nowait skipifsilent shellexec

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\desinstalar.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "QuitarServicio"

[Code]
// Actualización: detener el servicio antes de copiar (libera node.exe y los archivos).
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Codigo: Integer;
begin
  Exec(ExpandConstant('{sys}\sc.exe'), 'stop Farmacia', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Sleep(2000);
  Result := '';
end;

// Después de copiar: configurar base, servicio y firewall. Si falla, avisar con el registro.
procedure CurStepChanged(CurStep: TSetupStep);
var
  Codigo: Integer;
begin
  if CurStep = ssPostInstall then
  begin
    WizardForm.StatusLabel.Caption := 'Configurando la base de datos y el servicio...';
    if not Exec('powershell.exe', '-NoProfile -ExecutionPolicy Bypass -File "' + ExpandConstant('{app}\instalar.ps1') + '"',
      '', SW_HIDE, ewWaitUntilTerminated, Codigo) or (Codigo <> 0) then
      MsgBox('No se pudo terminar la configuración.' + #13#10 +
        'Revisa el registro en ' + ExpandConstant('{commonappdata}') + '\Farmacia\logs\instalacion.log', mbError, MB_OK);
  end;
end;
