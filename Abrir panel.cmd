@echo off
rem Abre el panel de licitaciones. La primera vez instala los componentes (un par de minutos).
rem Necesita Node.js 24 o superior: https://nodejs.org (version LTS).
title Panel de licitaciones
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo No encuentro Node.js. Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a abrir este archivo.
  pause
  exit /b 1
)
for /f %%v in ('node -p "parseInt(process.versions.node)"') do set NODE_MAYOR=%%v
if %NODE_MAYOR% LSS 24 (
  echo Tienes Node.js %NODE_MAYOR% y hace falta la 24 o superior. Instala la version LTS desde https://nodejs.org
  pause
  exit /b 1
)
node scripts\iniciar.ts --abrir
pause
