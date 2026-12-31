---
title: "FEAT-012 — UNIQUE en canciones.titulo: 409 Conflict + deduplicación controlada"
feature: FEAT-012
run: SF-20261231-002
branch: feature/FEAT-012-unique-titulo
date: 2026-12-31
estado: propuesta
tags: [spec, backend, go, postgres, unicidad, 409, migracion, harness]
---

# FEAT-012 — UNIQUE en `canciones.titulo`: 409 Conflict + deduplicación controlada

Cierra el hallazgo **D-SD-1** de la auditoría System Design de FEAT-011 (diferido por D6 de su spec): la tabla `canciones` (`backend/initdb/03_canciones.sql`) no tiene ningún constraint de unicidad sobre `titulo`, de modo que doble submit, reintentos o inserciones concurrentes crean duplicados silenciosos. También cierra los dos hallazgos pendientes del review gate de FEAT-011: probe automático de doble submit en harness y contrato 409 para duplicados.

## Objetivo

Garantir a nivel de **base de datos** (autoridad última) que no existan dos canciones con el mismo `titulo`, exponer ese conflicto como **409 Conflict** en `POST /canciones` con el envelope de error estándar, y verificarlo con un probe automático de doble submit.

## Alcance

1. **Esquema (DB)**: índice único sobre `canciones(titulo)`, aplicado por la **doble vía ya establecida** en FEAT-010 D1: `backend/initdb/03_canciones.sql` (volúmenes nuevos vía `docker-entrypoint-initdb.d`) **y** el mismo archivo embebido con `go:embed` ejecutado por el backend al arrancar (`backend/schema_embed.go` + `main.go:40`, con `log.Fatalf` fail-fast en `:41`). El DDL del índice es idempotente: `CREATE UNIQUE INDEX IF NOT EXISTS`. **No se crea un sistema de migraciones nuevo** (ver D2).
2. **Backend (MVC)**: el repositorio pgx traduce la violación de unicidad (SQLSTATE `23505`) a un error de dominio sentinela `models.ErrTituloDuplicado`; el controlador `cancion_controller_create.go` lo mapea a **409** `{"error":{"code":"conflict","message":"ya existe una canción con ese título"}}` vía el helper `writeError` existente (mismo envelope que 400 `bad_request` y 413 `payload_too_large`). La race condition de dos INSERT simultáneos con mismo título queda resuelta por la DB: una sentencia gana y la otra recibe 23505 → 409; el servidor no necesita locks ni serialización propia.
3. **Probe automático de doble submit**: extensión de `frontend/scripts/test-alta-contrato.ts` (harness HTTP existente, sin Chrome) con dos casos: duplicado secuencial → 409 y carrera concurrente (`Promise.all` de dos POST idénticos) → exactamente un 201 y el resto 409.
4. **Tests Go**: caso de integración (tag `integration`, `TEST_DATABASE_URL`) que verifica `Create` duplicado → `errors.Is(err, models.ErrTituloDuplicado)` y la carrera concurrente desde Go.
5. **Limpieza de la BD viva** (tarea operativa, NO código de producción): procedimiento documentado para deduplicar los 209 artefactos de test actuales antes de que el backend pueda arrancar con el índice nuevo (ver T-OP1 y D3).
6. **Frontend**: verificación (sin cambio esperado) de que el 409 se muestra íntegro — `api.ts:115` propaga `body.error.message` como `Error`, `useCanciones.crear` lo relanza (`useCanciones.ts:142-151`), `CancionForm.tsx` lo captura (`:55-57`) y lo muestra en `role="alert"` (`:141`), re-habilitando el botón en `finally`. Si la verificación revelara alguna caída, el cambio se minimiza a ese punto y se documenta.

## Fuera del alcance (explícito)

- **Unicidad normalizada** (case/acento-insensitive en el dato almacenado): se descarta, ver D4. La búsqueda difusa del frontend (`lib/busqueda.ts` normaliza NFD) sigue funcionando sin cambios: normaliza en consulta, no en almacenamiento.
- **Sistema de migraciones versionada** (`backend/migrations/` con tabla de control): YAGNI; la doble vía initdb+embed ya resuelve volúmenes nuevos y vivas (D2).
- **DELETE/PUT de canciones**: sin requisito (FEAT-010 los dejó fuera; siguen respondiendo 405).
- **TRUNCATE/DELETE automático desde el código**: la limpieza de la BD viva es acción operativa con confirmación explícita del usuario (regla del repo: nada destructivo sin confirmación); la feature **no asume** que la BD viene limpia ni **depende** de que esté limpia en runtime (solo en el gate de arranque, D3).
- **Rate limiting, auth**: sin cambios (riesgos abiertos de FEAT-010 R3/R4 siguen vigentes).
- **Dependencias nuevas** (Go o npm): ninguna.

## Decisiones

- **D1 — El índice único es la autoridad; el servidor solo lo traduce.** La garantía de no-duplicados vive en Postgres (índice único), no en lógica de aplicación: cubre doble submit, doble pestaña, carrera concurrente y cualquier cliente malicioso sin trusting. El backend únicamente mapea 23505 → 409.
- **D2 — Estrategia de migración para BD vivas: extender la doble vía existente, sin tabla de migraciones.** Se añade al mismo `03_canciones.sql` la línea `CREATE UNIQUE INDEX IF NOT EXISTS canciones_titulo_uniq ON canciones(titulo);`. Volúmenes nuevos: initdb (orden alfabético 01→03). Volúmenes ya inicializados: el backend lo ejecuta al arrancar vía `go:embed` (fail-fast, patrón FEAT-010 D1 ya en producción en `schema_embed.go`/`main.go`). **Consecuencia aceptada**: si la BD viva contiene títulos duplicados, el arranque del backend falla con error 23505 y mensaje claro — esto es un **gate operativo deliberado** que fuerza la deduplicación documentada (D3/T-OP1) antes de habilitar escrituras; preferible a un arranque "silenciosamente degradado" sin unicidad. Un `backend/migrations/` versionado solo se justifica cuando haya esquemas múltiples evolucionando; hoy hay un solo DDL idempotente. **Confirmado por el usuario 2026-12-31.**
- **D3 — Deduplicación de la BD viva = TRUNCATE con confirmación del usuario.** Estado verificado 2026-12-31: 209 filas, 65 títulos distintos, **todo artefacto de test** (harnesses de contrato/E2E). Procedimiento operativo: `docker exec biblia_db psql -U biblia -d biblia -c "TRUNCATE canciones RESTART IDENTITY;"` — **destructivo, requiere confirmación explícita del usuario en el momento de la ejecución** (no lo ejecuta ningún automatismo de la feature). Alternativa descartada: `DELETE` conservando la fila más vieja por título (`DELETE FROM canciones a USING canciones b WHERE a.titulo=b.titulo AND a.id>b.id`) — conserva 65 filas pero mantiene IDs con huecos y mezcla artefactos con dato real inexistente; TRUNCATE es más simple, deja la secuencia en 1 y el estado es auditable (`SELECT COUNT(*)`=0). Si el usuario confirma que hay dato real que preservar, se ejecuta la alternativa y se documenta en la trazabilidad.
- **D4 — Semántica de unicidad: EXACTA sobre el título almacenado, sin normalizar.** Unicidad sobre el valor byte a byte que el cliente envía: `"A"` ≠ `"a"` ≠ `"Á"` ≠ `"A "` son títulos distintos y todos se aceptan. Justificación: (a) no altera el dato almacenado — preserva el AC2 de FEAT-010 (letra/título íntegros byte a byte, round-trip verificado); (b) normalizar en servidor cambiaría el dato visible y podría colisionar títulos legítimos distintos (p.ej. nombres que solo se distinguen por acento); (c) la búsqueda difusa ya normaliza en **consulta** en el cliente, por lo que la UX de encontrar duplicados casi-idénticos no se degrada; (d) es la opción más simple: cero código de normalización en el servidor, la DB aplica `=` natural del collation. Normalización en almacenamiento (columna generada + índice sobre normalizado) queda como mejora futura solo si el usuario reporta confusión real; cambiaría el contrato de datos y merece feature propia. **Confirmado por el usuario 2026-12-31: semántica exacta.**
- **D5 — Traducción 23505 vive en el repositorio, mapeo HTTP en el controlador.** `PgxCancionRepo.Create` envuelve el `*pgconn.PgError` (code `23505`) en `models.ErrTituloDuplicado` (sentinela con `errors.Is`); el controlador hace `errors.Is(err, models.ErrTituloDuplicado)` → 409. Mantiene el controlador libre de detalles del driver pgx y el modelo libre de HTTP (MVC estricto). Código de error `conflict` (nuevo, siguiendo la convención snake_case de `bad_request`/`payload_too_large`/`not_found`).
- **D6 — Probe de doble submit: extender `test-alta-contrato.ts`, no crear harness nuevo.** El hallazgo era "probe automático de doble submit"; la garantía de servidor (duplicado secuencial 409 + carrera concurrente 1×201) es HTTP puro y encaja en el harness de contrato existente (mismo patrón `caso()`/`post()`, cero Chrome). El doble clic **en UI** ya está guardado en cliente (`CancionForm.tsx:41`) y verificado en runtime por FEAT-011; con UNIQUE+409 la guarda cliente pasa a ser redundante-defensiva, no se elimina (defensa en profundidad). Un archivo nuevo `test-alta-doblesubmit.ts` duplicaría infraestructura (~40 líneas de boilerplate) sin beneficio; se descarta por estándar de PR.
- **D7 — El 409 no cambia el estado del formulario más allá de lo ya existente.** `CancionForm` ya resetea solo en éxito y muestra `err.message` en `role="alert"`; ante 409 el usuario ve el mensaje del servidor, conserva los campos para corregir el título y reintenta. Sin cambio de código esperado en frontend (AC7 lo verifica).

## Criterios de aceptación

- **AC1 — Esquema**: en volumen Postgres **nuevo**, tras `docker compose up` + arranque del backend, `\d canciones` muestra el índice único `canciones_titulo_uniq` y `INSERT` duplicado directo por psql falla con 23505. Verificación: `psql -c "\d canciones"` + dos INSERT por psql.
- **AC2 — BD viva**: con la BD actual (209 filas, 65 títulos distintos) el arranque del backend **falla fail-fast** con error de unicidad (gate de D2/D3); tras el TRUNCATE confirmado por el usuario, el arranque es limpio y el índice existe. Verificación: logs de arranque antes/después + `psql`.
- **AC3 — 409 secuencial**: `POST /canciones` con `titulo` ya existente (misma semántica exacta, D4) devuelve **409** con body exacto `{"error":{"code":"conflict","message":"ya existe una canción con ese título"}}` y **no** persiste fila. Verificación: harness de contrato extendido.
- **AC4 — Carrera concurrente**: dos `POST` simultáneos (Promise.all) con mismo título nuevo → exactamente **un 201** (+Location) y **un 409**; el conteo de filas con ese título en BD es 1. Verificación: harness de contrato + test Go integration.
- **AC5 — Semántica exacta**: títulos `"DUP-EXACTA"`, `"dup-exacta"`, `"DÚP-EXACTA"` y `"DUP-EXACTA "` (con espacio) son **distintos** → los cuatro aceptados (201); el segundo envío del mismo valor exacto → 409. Verificación: harness de contrato.
- **AC6 — Probe doble submit automático**: `node scripts/test-alta-contrato.ts` (desde `frontend/`) incluye y pasa los casos de AC3/AC4/AC5 de forma reproducible; el doble submit ya no depende solo de la guarda cliente.
- **AC7 — Frontend íntegro**: al enviar un título duplicado desde `/canciones`, el usuario ve el mensaje del servidor (role="alert") sin recarga; el botón queda re-habilitado para corregir y reintentar. Verificación E2E/manual documentada; **cambio de código esperado: ninguno** (D7).
- **AC8 — Tests Go integration**: nuevo caso con tag `integration` (`TEST_DATABASE_URL`): `Create` duplicado → `errors.Is(err, models.ErrTituloDuplicado)`; carrera concurrente desde N goroutines → exactamente un éxito. Suite existente (`go test ./...` sin tag) sigue verde sin tocar BD.
- **AC9 — No regresión**: `go vet ./...`, `gofmt -l` limpio, `npm run lint`, `npm run build`, harnesses FEAT-010/011 existentes (contrato/defectos/e2e) en verde contra BD deduplicada; flujos `/` y `/proyector` intactos.
- **AC10 — Estándar de PR**: `python3 .software-factory/pr_check.py --base develop` PASS; diff total ≤400 líneas, ≤150 por archivo.
- **AC11 — Documentación post-merge**: notas Obsidian actualizadas en la compuerta (skill docs-update-after-merge): `backend-postgres.md` (constraint de unicidad + código 409), `manual-usuario.md` (mensaje de duplicado), `arquitectura.md` (mapeo 23505→409); sin cambios estructurales de diagrama (se añade una rama de error al existente solo si el diagrama feat-010 ya modela POST).

## Tareas atómicas

| T | Descripción | Archivos objetivo | Diff est. | Agente |
|---|-------------|-------------------|-----------|--------|
| T1 | **Esquema**: añadir `CREATE UNIQUE INDEX IF NOT EXISTS canciones_titulo_uniq ON canciones(titulo);` a `03_canciones.sql` (con comentario que cite D2/D4). Sin cambios en `schema_embed.go`/`main.go` (ya ejecutan el archivo completo). | `backend/initdb/03_canciones.sql` | ~4 | implement |
| T2 | **Modelo**: sentinela `ErrTituloDuplicado` + traducción de `*pgconn.PgError` code `23505` en `PgxCancionRepo.Create` (`errors.Is`-able, conserva `%w`). | `backend/models/cancion.go` o `pgx_cancion_repo.go` | ~15 | implement |
| T3 | **Controlador**: en `handleCreate`, `errors.Is(err, models.ErrTituloDuplicado)` → `writeError(w, 409, "conflict", "ya existe una canción con ese título")` antes del 500 genérico. | `backend/controllers/cancion_controller_create.go` | ~8 | implement |
| T4 | **Tests Go integration**: caso duplicado + carrera concurrente (N goroutines) con el patrón `testCancionRepo(t)` existente. | `backend/models/pgx_cancion_repo_crud_integration_test.go` | ~50 | test |
| T5 | **Harness contrato**: extender `test-alta-contrato.ts` con 3 casos (409 secuencial con envelope exacto; carrera Promise.all → 1×201+1×409; semántica exacta D4). Títulos con sufijo `Date.now()` para no interferir entre ejecuciones. | `frontend/scripts/test-alta-contrato.ts` | ~60 | test |
| T6 | **T-OP1 (operativa, no código)**: deduplicación de la BD viva vía TRUNCATE RESTART IDENTITY con confirmación explícita del usuario (D3). **✅ EJECUTADA 2026-12-31** (aprobación del usuario vía pregunta explícita): COUNT=0 verificado, `canciones_id_seq` reiniciada (last_value=1), API GET /canciones → `total:0`. Registrado en PROGRESS.md (`1542cb7`). Pendiente solo re-verificar arranque del backend limpio + índice creado tras T1. | (acción operativa completada) | 0 | orquestador + usuario |
| T7 | **Verificación completa**: suite Go (con y sin tag integration), `node scripts/test-alta-{contrato,defectos,e2e}.ts`, tsc/lint/build, pr_check; AC7 verificado en UI; docs Obsidian post-merge (AC11). | docs + ejecución | docs | test + reviewer |

T1→T2→T3 es una cadena mínima de 3 PRs o un solo PR (~30 líneas de código de producción; T4+T5 puede ir en un PR de pruebas). T6 es prerrequisito operativo de la verificación contra la BD viva pero **no** bloquea escribir el código. Orden sugerido: T1 → (T6 cuando el usuario confirme) → T2 → T3 → T4+T5 → T7.

## Plan de pruebas

**Normales**
- POST título nuevo → 201 + Location (sin regresión, harness existente).
- GET colección tras altas: orden estable `titulo,id` intacto.

**Borde**
- Duplicado secuencial exacto → 409 envelope exacto (AC3).
- Carrera concurrente mismo título → 1×201 + 1×409, fila única (AC4); repetida 10 veces para estabilidad.
- Variantes no idénticas (mayúsculas, acento, espacio) → todas 201 (AC5, documenta D4).
- Título frontera 200 runes tras deduplicación → 201 (no regresión FEAT-011).

**Error**
- Arranque del backend contra BD con duplicados → fail-fast 23505 legible (AC2, solo antes de T6).
- 400/413/405 existentes sin regresión (suite `test-alta-contrato.ts` completa).
- Race desde Go: N=8 goroutines mismo título → exactamente un `nil` error (AC8).

## Riesgos

1. **Fail-fast de arranque en BD viva con duplicados** (D2): aceptado como gate deliberado; el mensaje de error de Postgres (23505, constraint `canciones_titulo_uniq`) es la señal para ejecutar T6. Mitigación: documentado en AC2 y en la nota de instalación post-merge.
2. **TRUNCATE destruye dato real si lo hubiera**: el usuario declaró que las 209 filas son artefactos de test; aun así T6 exige confirmación explícita en el momento y se ofrece la alternativa conservativa (DELETE por título) si cambia el diagnóstico.
3. **Collation de la BD afecta la igualdad de textos**: el default de `biblia_db` determina si `"A"="a"` en el índice. Con collation determinista (C/POSIX) la unicidad es byte-exacta como especifica D4; si el collation resultara case-insensitive, AC5 lo detecta y se documenta el comportamiento real (no se fuerza `COLLATE "C"` sin evidencia de necesidad — decisión pospuesta a verificación).
4. **Duplicados casi-idénticos visibles en el catálogo** tras la feature (p.ej. "Amén" y "amén"): consecuencia esperada de D4; la búsqueda difusa los agrupa visualmente. Si molesta, la normalización en almacenamiento es feature futura (D4).
5. **Riesgos heredados de FEAT-010** (rate limiting, CORS abierto con escritura): no empeoran; UNIQUE reduce la superficie de escritura abusiva (máximo una fila por título).

## Seguridad (OWASP Top 10)

- **A01**: el constraint de DB rechaza duplicados independientemente del cliente; no se expone ningún endpoint nuevo.
- **A03 Injection**: sin SQL nuevo dinámico; el índice es DDL estático; el mapeo 23505 usa comparación de código de error, no de string en queries.
- **A04 Design/Insecure**: la unicidad acota la escritura (un título = una fila); el 409 no filtra información sensible (el título ya es del propio cliente).
- **A05**: fail-fast en arranque con esquema inconsistente = configuración inválida detectada temprano, no degradación silenciosa.
- Resto (A02/A06–A10): sin superficie nueva (sin secretos, sin deps, sin auth, sin datos personales nuevos).

## Verificación final

- Comandos: `go vet ./...`, `gofmt -l backend`, `go test ./...`, `go test -tags integration ./backend/models/` con `TEST_DATABASE_URL`, `npm run lint`, `npm run build`, `node scripts/test-alta-contrato.ts` (+defectos/e2e), `python3 .software-factory/pr_check.py --base develop`, 6 auditorías paralelas (skill parallel-quality-audits), compuerta `@reviewer`.
- Trazabilidad: fases en `.software-factory/runs/SF-20261231-002.json` vía `trace.py`; `propuesta` → `aprobada` al cerrar el review gate.
