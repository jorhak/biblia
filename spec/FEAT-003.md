# FEAT-003 — Backend Go + Postgres (versículos RVR1960)

Run: `SF-20261229-003` · Rama: `feature/FEAT-003-backend-postgres-versiculos` · Go **1.22** (CI).

## Contexto
`GET /versiculos` (lista paginada) y `GET /versiculos/{libro}/{capitulo}` sirviendo los **31.104
versículos únicos RVR1960** desde `biblia_rvr1960.csv`, persistidos en Postgres 16 (docker-compose).

> **Resolución de discrepancia (evidencia 2026-12-30)**: el CSV de origen contiene 31.210 filas de
> datos pero solo 31.104 claves únicas `(libro, capitulo, versiculo)` — **106 claves duplicadas**
> (verificado en vivo: `total_filas`=31210, `claves_unicas`=31104, `claves_duplicadas`=106).
> El seed resuelve la duplicidad **determinísticamente** con `DISTINCT ON (libro, capitulo,
> versiculo) ... ORDER BY texto` (conserva el texto alfabéticamente menor) sin modificar el CSV
> original. La cifra canónica es **31.104**, confirmada por la API (`"total":31104`).

## Criterios de aceptación
| ID | Criterio |
|----|----------|
| CA-1 | `docker compose up` en `backend/` levanta Postgres 16 y carga los **31.104 versículos únicos** desde el CSV (quoting RFC-4180 vía `COPY ... FORMAT csv`; las 106 claves duplicadas del CSV se resuelven determinísticamente con `DISTINCT ON ... ORDER BY texto`), sin hardcodear secretos (`.env` gitignored + `.env.example` versionado). |
| CA-2 | Schema `versiculos(libro TEXT, capitulo INT, versiculo INT, texto TEXT)`, PK `(libro, capitulo, versiculo)`, `CHECK capitulo>0 AND versiculo>0`. |
| CA-3 | `GET /versiculos?limit=&offset=` → `{data, limit, offset, total, next_offset}`; `ORDER BY libro, capitulo, versiculo`; limit 1–100 (default 20); offset ≥ 0. |
| CA-4 | `limit=0`, `limit=101`, `offset=-1` → `400 {"error":{"code":"bad_request",...}}`. |
| CA-5 | `GET /versiculos/G%C3%A9nesis/1` → 200 con versículos del cap. 1 de Génesis (libro acentuado). |
| CA-6 | Capítulo no existente → `404 not_found`; `POST /versiculos` → `405` con header `Allow: GET`. |
| CA-7 | `Content-Type: application/json; charset=utf-8` en todas las respuestas. |
| CA-8 | `GET /health` sigue funcionando sin cambios. |
| CA-9 | Única nueva dependencia: `github.com/jackc/pgx/v5` (pgxpool, `MaxConns=4`, `MaxConnLifetime=1h`, `MaxConnIdleTime=30m`); consultas 100% parametrizadas; `DATABASE_URL` 12-factor con default de desarrollo. |
| CA-10 | `gofmt -l` sin salidas, `go vet ./...` limpio, `go test ./...` verde (tests unitarios sin DB: fake in-memory de `VerseRepository`). |
| CA-11 | Documentación: `docs/backend-postgres.md` + secciones en `docs/arquitectura.md`/`docs/instalacion.md` + diagrama `.drawio` en `docs/diagramas/`; entrega final con `curl` real ejecutado y su respuesta JSON. |

## Decisiones
- Seed: `COPY FROM '/seed/biblia_rvr1960.csv' WITH (FORMAT csv, HEADER true)` en `/docker-entrypoint-initdb.d/02_seed.sql`; re-seed = `docker compose down -v`.
- Nombres de libros se conservan crudos del CSV (incl. prefijo `S.` en Evangelios) — documentado.
- `next_offset = offset + limit` (indicador simple); el cliente deja de iterar cuando `offset >= total`.
- MVC: `routes` → `controllers` → `models` (contrato `VerseRepository` ya fijado en `models/versiculo.go`); DI por constructor desde `main.go`.
- Tests de integración opcionales: build tag `//go:build integration`, skip sin `TEST_DATABASE_URL`.
- Errores: envelope único `{"error":{"code","message"}}`; códigos `bad_request|not_found|method_not_allowed|internal`.

## Fuera de scope
Consumo frontend (feature posterior), containerizar el backend, auth/rate-limit/cache, full-text search, índices adicionales (YAGNI a 31K filas).

## Tareas atómicas
| T | Alcance | Líneas est. |
|---|---------|-------------|
| T1 | `backend/docker-compose.yml`, `backend/initdb/01_schema.sql`, `02_seed.sql`, `backend/.env.example` + `.env` local (gitignored) | ~90 |
| T2 | `models/pgx_verse_repo.go` (impl. `VerseRepository` con pgxpool) + tests de integración (tag `integration`) | ~180 |
| T3 | `controllers/versiculo_controller.go` (sustituir stubs), `routes` wiring, `main.go` DI | ~240 |
| T4 | Docs (CA-11) + diagrama `.drawio` | ~140 |
| T5 | Ejecución suite + curls reales documentados | ~60 |

## Tests (test-first)
`controllers/versiculo_controller_test.go`: `TestListadoDefaultCA4` (verde/rojo según impl.),
`TestListadoLimitExcedeMaximo`, `TestListadoLimitCero`, `TestListadoOffsetNegativo`,
`TestCapituloNoEncontrado`, `TestMetodoNoPermitido`, `TestCapituloConAcento`, `TestListadoErrorRepo`.
Fake in-memory con inyección de errores (`listErr`, `countErr`, `findErr`).
