@echo off
rem Prepare les reglages prives d'EMA Cloud. Aucun envoi, aucune valeur affichee.
setlocal
set "EMA_FILE=%~dp0cles-cloud.env"
set "EMA_ID=%~1"
if exist "%EMA_FILE%" (
 echo Le fichier existe deja. Rien n'a ete modifie :
 echo %EMA_FILE%
 goto fin
)
if not defined EMA_ID echo Le numero est affiche a cote du nom de votre personnage, dans Comptes EVE.
if not defined EMA_ID set /p "EMA_ID=Numero du personnage administrateur : "
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; if($env:EMA_ID -notmatch '^\d{6,12}$'){Write-Host 'Numero non valide. Rien n''a ete cree.'; exit 1}; $r=[Security.Cryptography.RandomNumberGenerator]::Create(); function NewHex($n){$b=New-Object byte[] $n; $r.GetBytes($b); -join($b|ForEach-Object{$_.ToString('x2')})}; $t='EMA_DATA_KEY_V2='+(NewHex 32)+[char]10+'CRON_SECRET='+(NewHex 32)+[char]10+'EMA_ADMIN_CHARACTERS='+$env:EMA_ID+[char]10; $f=[IO.File]::Open($env:EMA_FILE,'CreateNew'); $d=[Text.Encoding]::ASCII.GetBytes($t); $f.Write($d,0,$d.Length); $f.Close()"
if errorlevel 1 goto fin
echo Fichier cree : %EMA_FILE%
echo 1. Copiez ce fichier sur un support prive, par exemple une cle USB.
echo 2. Dans Vercel, ouvrez le projet puis Settings, Environment Variables.
echo 3. Importez ce fichier pour Production uniquement, puis relancez le deploiement.
echo 4. Ne modifiez pas et ne supprimez pas EMA_DATA_KEY.
echo Ne partagez jamais ce fichier.
:fin
if "%~1"=="" pause
