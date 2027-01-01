#!/bin/bash
# Opens SnakeHeads with a double click. Abre SnakeHeads con doble clic.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"

finish() {
  echo
  read -n 1 -s -r -p "  Pulsa una tecla para terminar. / Press any key to finish."
  echo
  exit "$1"
}
get_node() {
  echo
  echo "  Pulsa una tecla para abrir su página. Descarga la versión LTS, instálala"
  echo "  y vuelve a hacer doble clic en este archivo."
  echo "  Press a key to open its page. Download the LTS version, install it"
  echo "  and double-click this file again."
  read -n 1 -s -r
  open "https://nodejs.org"
  exit 1
}
failed() {
  echo
  echo "  Algo no salió bien. Copia lo que dice arriba si vas a pedir ayuda, sin tus claves."
  echo "  Something went wrong. Copy what it says above if you ask for help, never your keys."
  finish 1
}

printf '\n  SnakeHeads\n\n'
if ! command -v node >/dev/null; then
  echo "  Falta instalar Node.js, el programa que hace funcionar la app."
  echo "  Node.js, the program that runs the app, is missing."
  get_node
fi
node scripts/ready.mjs
case $? in
  0) ;;
  3)
    echo "  Preparando la app. Solo pasa la primera vez o al actualizarla: espera unos minutos."
    echo "  Getting the app ready. Only the first time or after an update: wait a few minutes."
    echo
    npm ci --no-audit --no-fund || failed
    ;;
  4)
    echo "  Tu Node.js es muy antiguo. Instala la versión LTS de https://nodejs.org"
    echo "  Your Node.js is too old. Install the LTS version from https://nodejs.org"
    get_node
    ;;
  *) failed ;;
esac
echo
echo "  Abriendo… Deja esta ventana abierta mientras usas la app. Al terminar, pulsa Ctrl+C."
echo "  Opening… Keep this window open while you use the app. Press Ctrl+C when you finish."
npm start --silent
code=$?
# Ctrl+C is the way to close it, not a problem.
[ $code -eq 0 ] || [ $code -eq 130 ] && finish 0
failed
