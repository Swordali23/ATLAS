#!/bin/bash
# Lanceur macOS et Linux : double-cliquez dessus.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  Atlas a besoin de Node.js, un logiciel gratuit."
  echo "  Installez la version LTS depuis https://nodejs.org puis relancez Atlas."
  echo
  command -v open >/dev/null 2>&1 && open https://nodejs.org/fr/download
  read -r -p "  Appuyez sur Entrée pour fermer."
  exit 1
fi
node scripts/start.mjs || read -r -p "  Appuyez sur Entrée pour fermer."
