# PLAN — "nuestro cerebro" (memoria persistente, plan maestro)

> **Protocolo obligatorio**: leer `PLAN.md`, `PROGRESS.md`, `ERROR.md` ANTES de cualquier
> acción de transición de fase. Actualizar `PROGRESS.md` y `HISTORY.md` DESPUÉS de cada fase.
> Registrar en `ERROR.md` CADA error ANTES de resolverlo o reintentar.

## Momento actual (2026-12-29, ~18:45 UTC)
- Run: `SF-20261229-003` · Feature: `FEAT-003` · Rama: `feature/FEAT-003-backend-postgres-versiculos` (HEAD `bb9082f`).
- Fase actual: **`implement`** — `spec`/`research`/`test_first` = `passed`; `test_first` cerró 2026-12-29T18:16:20Z.
- Decisión vigente: **fallback manual del orquestador para T1→T3** porque el subagente
  `@implement` (`ses_d3cf978c6ffeJqCOwWM5OiWiMs`) fue cancelado por fallo de background
  compaction (ERROR.md #1). **No reintentar** ese subagente sin aprobación explícita del usuario.
- Todo el trabajo está **uncommitted** sobre `bb9082f`; no hacer `git add`/`commit` sin registro del orquestador.

## Lo que YA existe en disco (verificado)
| Archivo | Estado |
|---|---|
| `spec/FEAT-003.md` | Spec completa: CA-1..CA-11, T1..T5, decisiones de seed |
| `backend/models/versiculo.go` | `Versiculo{Libro,Capitulo,Versiculo,Texto}` + interfaz `VerseRepository` (firmas fijas) |
| `backend/controllers/versiculo_controller.go` | Stubs 500 en `handleList`/`handleChapter`; `NewVerseController(repo)`; mux `/versiculos` + `/versiculos/` |
| `backend/controllers/versiculo_controller_test.go` | 8 tests (contrato de T3), fake in-memory con `listErr/countErr/findErr`; `newFakeRepo()` = 25 items |
| `backend/routes/routes.go` | Solo `/health`; `main.go` usa `BACKEND_PORT` (default 8080) |
| `backend/go.mod` | `go 1.22`, module `github.com/jorhak/biblia/backend`, sin dependencias aún |
| `biblia_rvr1960.csv` (raíz) | Fuente: 31.210 filas + header, 66 libros, RFC-4180 (verificado) |

## Lo que FALTA (tareas atómicas, de `spec/FEAT-003.md`)
| T | Tarea | Estado |
|---|---|---|
| T1 | Infra: `backend/docker-compose.yml` (Postgres 16, healthcheck), `backend/.env` (gitignored) + `.env.example`, `backend/initdb/01_schema.sql` + `02_seed.sql` (`COPY FROM '/seed/biblia_rvr1960.csv' WITH (FORMAT csv, HEADER true)`), CSV montado read-only en `/seed/` (mount relativo `../biblia_rvr1960.csv`) | **PENDIENTE — nada en disco** |
| T2 | `go get github.com/jackc/pgx/v5@v5.14.1` (única dep nueva) + `backend/models/pgx_verse_repo.go` (pgxpool: MaxConns=4, MaxConnLifetime=1h, MaxConnIdleTime=30m; consultas 100% parametrizadas) | PENDIENTE |
| T3 | Controller real: 400/404/405 con `Allow`, error `{"error":{"code","message"}}` (códigos `bad_request\|not_found\|method_not_allowed\|internal`), envelope `{data,limit,offset,total,next_offset}`, limit 1–100 (default 20), offset ≥ 0, `ORDER BY libro,capitulo,versiculo`, `FindByChapter` vacío → 404; DI en `routes.go`/`main.go` | PENDIENTE |
| T4 | Docs: `docs/backend-postgres.md` con curls + JSON real capturado + diagrama `docs/diagramas/*.drawio` | PENDIENTE |
| T5 | Suite final: `gofmt -l .`, `go vet ./...`, `go test ./...` (8/8), tests de integración (tag `integration`, skip sin `TEST_DATABASE_URL`) | PENDIENTE |

## Protocolo de transiciones (no negociable)
1. **Antes de actuar**: leer PLAN/PROGRESS/ERROR (esta trinidad es el único estado confiable).
2. **Ante un error**: detener → registrar en `ERROR.md` con evidencia (fase, salida, archivo:línea) → **notificar al usuario en ese momento** → resolver → verificar. Nunca reintentar en silencio (skill `resolve-errors-first`).
3. **Antes de `trace.py step`**: cero errores abiertos.
4. **Después de cada fase**: actualizar `PROGRESS.md`, anexar a `HISTORY.md`, cerrar la entrada en `ERROR.md`.
5. Post-implement: verify (suite + 6 auditorías en paralelo) → `@reviewer` hasta `APPROVE` → `pr_check.py` (≤400 líneas) → merge `--no-ff` a `develop`/`qa` → PR a `main`.

## Reglas técnicas fijas (no re-decidir sin motivo)
- Schema: `versiculos(libro TEXT, capitulo INT, versiculo INT, texto TEXT)`, PK `(libro,capitulo,versiculo)`, `CHECK capitulo>0 AND versiculo>0`.
- Re-seed = `docker compose down -v`. Seed = `COPY ... FORMAT csv` (RFC-4180), **nunca** split por coma.
- Libros acentuados: URL-encoding en curls (`G%C3%A9nesis`); `S. Juan` con nombre crudo.
- `GET /health` se mantiene intacto; todos los comandos Go desde `backend/`.
