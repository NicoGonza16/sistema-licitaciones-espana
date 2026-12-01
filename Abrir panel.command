#!/bin/bash
# Abre el panel de licitaciones en macOS (doble clic). La primera vez instala los componentes.
# Necesita Node.js 24 o superior: https://nodejs.org (versión LTS).
# Si macOS no deja abrirlo, abre la carpeta en Claude y escribe /abrir-panel.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "No encuentro Node.js. Instálalo desde https://nodejs.org (versión LTS) y vuelve a abrir este archivo."
  read -r -p "Pulsa Intro para cerrar."
  exit 1
fi
MAYOR=$(node -p "parseInt(process.versions.node)")
if [ "$MAYOR" -lt 24 ]; then
  echo "Tienes Node.js $MAYOR y hace falta la 24 o superior. Instala la versión LTS desde https://nodejs.org"
  read -r -p "Pulsa Intro para cerrar."
  exit 1
fi
node scripts/iniciar.ts --abrir
