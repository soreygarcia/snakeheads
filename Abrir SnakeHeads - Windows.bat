@echo off
rem Opens SnakeHeads with a double click. Abre SnakeHeads con doble clic.
title SnakeHeads
pushd "%~dp0"
echo.
echo   SnakeHeads
echo.
if not exist "package.json" goto zipped
set "PATH=%PATH%;%ProgramFiles%\nodejs"
node -v >nul 2>nul
if errorlevel 1 goto nonode
node scripts\ready.mjs
if errorlevel 4 goto oldnode
if errorlevel 3 goto install
if errorlevel 1 goto failed
goto open

:install
echo   Preparando la app. Solo pasa la primera vez o al actualizarla: espera unos minutos.
echo   Getting the app ready. Only the first time or after an update: wait a few minutes.
echo.
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed

:open
echo.
echo   Abriendo... Deja esta ventana abierta mientras usas la app, y cierrala al terminar.
echo   Opening... Keep this window open while you use the app, and close it when you finish.
echo.
call npm start --silent
if errorlevel 1 goto failed
goto end

:zipped
echo   Primero descomprime la carpeta: clic derecho en el ZIP, "Extraer todo".
echo   Unzip the folder first: right-click the ZIP, "Extract All".
goto end

:oldnode
echo   Tu Node.js es muy antiguo. Instala la version LTS de https://nodejs.org
echo   Your Node.js is too old. Install the LTS version from https://nodejs.org
goto getnode

:nonode
echo   Falta instalar Node.js, el programa que hace funcionar la app.
echo   Node.js, the program that runs the app, is missing.

:getnode
echo.
echo   Pulsa una tecla para abrir su pagina. Descarga la version LTS, instalala
echo   y vuelve a hacer doble clic en este archivo.
echo   Press a key to open its page. Download the LTS version, install it
echo   and double-click this file again.
pause >nul
start "" "https://nodejs.org"
exit /b 1

:failed
echo.
echo   Algo no salio bien. Copia lo que dice arriba si vas a pedir ayuda, sin tus claves.
echo   Something went wrong. Copy what it says above if you ask for help, never your keys.

:end
echo.
pause
