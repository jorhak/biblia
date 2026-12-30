#!/usr/bin/env bash
# check_unused_imports.sh — Detecta imports sin usar en archivos Go.
#
# Usa el compilador/vet de Go como fuente de verdad (exacto, sin dependencias
# nuevas). Reporta cada `file:line: "pkg" imported and not used`.
#
# Uso:
#   bash check_unused_imports.sh [dir]
# Entorno:
#   GO_TAGS   tags de build a incluir (p. ej. "integration").
set -euo pipefail

DIR="${1:-backend}"
cd "$DIR"

TAGS_FLAG=()
if [[ -n "${GO_TAGS:-}" ]]; then
  TAGS_FLAG=("-tags=${GO_TAGS}")
fi

# go vet type-checka paquetes e incluí _test.go; go build valida el build normal.
# Combinamos ambos para cubrir archivos de test con y sin build tags.
combined="$(
  { go build "${TAGS_FLAG[@]}" ./... 2>&1 || true; \
    go vet "${TAGS_FLAG[@]}" ./... 2>&1 || true; } \
  | grep -E 'imported and not used' | sort -u || true
)"

if [[ -z "$combined" ]]; then
  echo "OK: no unused imports"
  exit 0
fi

echo "IMPORTS SIN USAR detectados:"
printf '%s\n' "$combined"
exit 1