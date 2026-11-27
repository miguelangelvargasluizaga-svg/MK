@echo off
echo Compilando INFRACHECK (PWA + Service Worker + activos offline)...
call npm run lint
if errorlevel 1 (
  echo Error de verificacion TypeScript.
  pause
  exit /b 1
)
call npm run build
if errorlevel 1 (
  echo Error en compilacion de produccion.
  pause
  exit /b 1
)
echo Compilacion finalizada correctamente en la carpeta dist\.
pause
