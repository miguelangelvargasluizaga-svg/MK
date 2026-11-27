@echo off
echo Instalando dependencias de INFRACHECK...
call npm install
if errorlevel 1 (
  echo Error al instalar dependencias. Verifique Node.js y npm.
  pause
  exit /b 1
)
echo Dependencias instaladas correctamente.
pause
