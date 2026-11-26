@echo off
title Sistema de Compras - Fundacion CAMO
cd /d "%~dp0"

echo ============================================
echo   Sistema de Compras - Fundacion CAMO
echo   Servidor local en la red
echo ============================================
echo.
echo Otras personas entraran con:  http://10.213.2.81:3000
echo (si la IP de esta PC cambia, revisa ipconfig)
echo.
echo Para DETENER el servidor, cierra esta ventana
echo o presiona Ctrl+C.
echo.

if not exist ".next" (
  echo [Aviso] Todavia no hay version de produccion.
  echo Se esta compilando por primera vez, espera unos minutos...
  echo.
  call npm.cmd run build
  if errorlevel 1 (
    echo.
    echo La compilacion fallo. Muestra el error de arriba.
    pause
    exit /b 1
  )
)

call npm.cmd start
pause
