---
name: go-unused-imports
description: >-
  Valida y elimina imports sin usar en archivos Go para evitar el error de build
  "imported and not used". Úsala siempre que @implement cree o edite archivos .go
  (incluidos _test.go) antes de dar por terminada una tarea.
---

# Eliminar Imports Sin Usar (Go)

En Go, un import sin usar **rompe el build** con `X imported and not used`. Este
skill garanteza que ningún import huérfano llegue al repositorio.

## Cuándo aplicar
- Después de crear o editar cualquier archivo `.go` (incluidos `_test.go`).
- Antes de reportar una tarea de `@implement` como terminada.
- Cuando `go build`/`go vet` falle con `imported and not used`.

## Flujo de trabajo (obligatorio)

1. **Detectar**: desde `backend/` ejecuta el chequeo determinista:
   ```bash
   bash .agents/skills/go-unused-imports/scripts/check_unused_imports.sh
   ```
   El script compila el árbol y lista cada `file:line: "pkg" imported and not used`.
   Si hay build tags (p. ej. `integration`), el script los incluye vía `GO_TAGS`.

2. **Eliminar**: para cada import reportado, quita la línea del bloque `import`
   con la herramienta `edit`. Reglas:
   - Borra solo la línea del paquete no usado; no toques otros imports.
   - Imports en blanco (`_ "pkg"`) y con alias (`x "pkg"`) **sí se cuentan como
     usados** si el código los referencia; el script solo reporta los realmente
     sin uso, así que confía en su salida.
   - Si un bloque `import` queda vacío, elimínalo por completo.

3. **Reverificar**: vuelve a ejecutar el script hasta que imprima
   `OK: no unused imports`. Nunca dejar el error para "después".

4. **Reportar**: indica qué archivos se editaron y confirma que el chequeo pasó.

## Reglas de prevención (evita el problema de origen)
- **No importes "para después"**: escribe primero el código que consume el
  paquete y agrega el import solo cuando exista su uso.
- Un import se agrega en la misma edición que introduce su primer uso.
- Si eliminas el último uso de un paquete, elimina también su import.

## Notas
- El chequeo usa el compilador de Go como fuente de verdad: es exacto y no
  requiere dependencias nuevas (no asume `goimports`).
- En el frontend (TypeScript/Next.js) los imports sin usa los captura
  `npm run lint`; este skill es específico del backend Go.