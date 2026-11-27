@echo off
echo Ejecutando pruebas automatizadas Vitest y node:test...
call npm test
if errorlevel 1 (
  echo Fallaron las pruebas Vitest.
  pause
  exit /b 1
)
call npm run test:node
if errorlevel 1 (
  echo Fallaron las pruebas node:test.
  pause
  exit /b 1
)
echo Todas las pruebas automatizadas pasaron correctamente.
pause
