#!/usr/bin/env bash
# JULKAISU GITHUB PAGESIIN
# Luo julkisen repon, lähettää tiedostot ja laittaa Pagesin päälle.
# Tarvitset GitHubin komentorivityökalun (gh) ja kirjautumisen: gh auth login
set -euo pipefail
cd "$(dirname "$0")"
NIMI="${1:-apulinja-demo}"
KAYTTAJA="$(gh api user --jq .login)"

# 1. Repo ja tiedostojen lähetys
gh repo create "$KAYTTAJA/$NIMI" --public --source . --remote origin --push --description "Kuvitteellinen hätäsovellus: soittaja näkee oman ambulanssinsa etenemisen"

# 2. Pages päälle: sivu julkaistaan main-haaran juuresta
gh api -X POST "repos/$KAYTTAJA/$NIMI/pages" -f "source[branch]=main" -f "source[path]=/" >/dev/null

echo "Valmis. Sivu aukeaa parin minuutin päästä: https://$KAYTTAJA.github.io/$NIMI/"
