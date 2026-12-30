# FEAT-004 — Endpoint singular `/versiculo` + adaptador de libros con/sin acentos

**Run**: SF-20261230-001 · **Rama**: `feature/FEAT-004-versiculo-singular` · **Fecha**: 2026-12-30

## Alcance

1. Nuevo endpoint singular `GET /versiculo/{libro}/{capitulo}/{versiculo}` que devuelve
   exactamente un versículo: `{"libro","capitulo","versiculo","texto"}`.
2. Adaptador de nombres de libros (`models.BookResolver` + `models.NormalizeBookName`):
   resuelve cualquier variante sin acentos, con acentos o en mayúsculas al nombre
   canónico almacenado en la DB (p. ej. `Genesis`/`GENESIS`/`génesis` → `Génesis`).
3. El adaptador se aplica también al endpoint existente `GET /versiculos/{libro}/{capitulo}`.

## Criterios de aceptación

- **CA-1**: `GET /versiculo/{libro}/{capitulo}/{versiculo}` → 200 con shape
  `{"libro":string,"capitulo":int,"versiculo":int,"texto":string}`.
- **CA-2**: El adaptador acepta nombres con y sin acentos e independientemente del
  caso para los libros existentes (66 libros, incl. `S. Mateo`, `1 Corintios`).
- **CA-3**: Libro desconocido → 404 `not_found`; capítulo/versículo no numérico o < 1 →
  404 `not_found` (consistente con FEAT-003); segmentos de sobra → 404 envelope JSON.
- **CA-4**: Método no GET sobre `/versiculo/...` → 405 `method_not_allowed` con header `Allow`.
- **CA-5**: `GET /versiculos/{libro}/{capitulo}` también resuelve variantes sin acento.
- **CA-6**: gofmt/vet limpios; unit + integration verdes; límites de PR (≤400 líneas).
- **CA-7**: Smoke HTTP real contra :8080 (curl) documentado en `docs/backend-postgres.md`.

## Diseño

- `models/books.go`: `NormalizeBookName` (minúsculas + sin diacríticos, map estático
  es-ES, sin dependencias nuevas) y `BookResolver` (map normalizado→canónico).
- Interfaz `VerseRepository` += `FindVerse(ctx, libro, capitulo, versiculo)` (nil,nil si
  no existe) y `DistinctBooks(ctx)` (nombres canónicos, para construir el resolver en el
  arranque). Implementado en `PgxVerseRepo` y en el fake de tests.
- Controller: `NewVerseController(repo, books)`; nueva ruta `/versiculo` y `/versiculo/`
  → `handleVerse`; `handleChapter` resuelve el alias antes de consultar.
- `routes.NewRouter(repo, books)`; `main.go` carga `DistinctBooks` al arrancar.

## Fuera de alcance

- Búsqueda por texto, alias en inglés, nuevos datos en la DB, frontend.