#!/bin/bash
# Prepara uma pasta de render a partir do kit da série + as cenas de um episódio.
# Uso: kit/montar.sh episodios/03-gps-einstein /caminho/da/pasta-de-render
# Depois, na pasta de render: npm install && node render.js --out frames --workers 3
set -e
KIT=$(cd "$(dirname "$0")" && pwd); EP=$(cd "$1" && pwd); DEST=${2:?informe a pasta de render}
mkdir -p "$DEST"
cp "$KIT/index.html" "$KIT/render.js" "$KIT/package.json" "$EP/tempos.json" "$DEST/"
if [ -f "$EP/cenas.js" ]; then cat "$KIT/base.js" "$EP/cenas.js" > "$DEST/main.js"; else cp "$EP/main.js" "$DEST/main.js"; fi
echo "Pronto: $DEST (main.js com $(wc -l < "$DEST/main.js") linhas)"
