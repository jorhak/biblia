---
title: "FEAT-010 — Gestión de canciones: backend + búsqueda difusa + proyección por párrafos"
feature: FEAT-010
run: SF-20261230-007
fecha: 2026-12-30
estado: propuesta
tags: [spec, backend, go, postgres, frontend, nextjs, busqueda-difusa, broadcastchannel, proyeccion]
---

# FEAT-010 — Gestión de canciones: backend + búsqueda difusa + proyección por párrafos

## Objetivo

Permitir al usuario **gestionar canciones** (título, cantante, género cerrado, año, letra) en la misma base Postgres, **buscarlas de forma difusa y coherente** desde el frontend (acentos, mayúsculas, typos ligeros, substrings), y **proyectarlas por párrafos** en la ventana proyector con navegación ↑/↓ por párrafo (no por canción), reutilizando los patrones consolidados de FEAT-008 (BroadcastChannel) y FEAT-009 (TTL 6 h, purga, panel lateral).

## Alcance

**Dentro del alcance:**

1. **Backend Go (MVC)**: tabla `canciones` en la misma DB Postgres; repositorio pgx con consultas preparadas; controlador HTTP con validación de entrada; endpoints de lectura y alta.
2. **Modelo de datos**: `canciones(id, titulo, cantante NULL, genero enum cerrado, anio NULL, letra)`. Género cerrado: `cumbia, pop, himno, alabanzas, adoracion, otros`.
3. **API REST**: `GET /canciones` (listado paginado, mismo envelope que versículos), `GET /canciones/{id}`, `POST /canciones` (alta validada).
4. **Frontend**: ruta `/canciones` con navbar de dos secciones (**Biblia** / **Canciones**), búsqueda difusa en cliente, panel izquierdo «a proyectar» (semántica FEAT-009: TTL 6 h, máx 20, purga en carga/escritura + timer 60 s, botón limpiar), clic en canción la selecciona para proyectar, ↑/↓ cambian **el párrafo** de la canción proyectada.
5. **Protocolo proyector**: extensión retrócompatible de `MensajeProyector` con `{tipo:"cancion"}` y `{tipo:"navegar_cancion"}`; `/proyector` renderiza el párrafo actual según el modo activo.

**Fuera del alcance (explícito):**

- **Borrar/editar canciones** (DELETE/PUT): no requerido; la API de canciones solo expone GET + POST. Los métodos no listados responden 405.
- **Búsqueda difusa en servidor**: el requisito 3 la sitúa en el frontend; el backend solo filtra por `genero` (equality) y pagina.
- **Rate limiting**: no existe patrón de rate limiting en el repo (verificado: `routes/`, `controllers/`); no se introduce uno nuevo sin justificación (queda como riesgo abierto R4).
- **Autenticación/roles**: la app sigue siendo una herramienta local sin auth; no se introduce auth en esta feature.
- **Modificar `index.html`/`proyector.html` de la raíz**: prohibido por el planteamiento de la feature.
- **Dependencias nuevas** (npm o Go): no se autoriza ninguna; la búsqueda difusa se implementa con APIs nativas (`String.normalize`, comparaciones propias) y las pruebas con `node:assert` + type stripping, igual que FEAT-009.
- **Seed de canciones de ejemplo**: opcional, se decide en R5 (recomendación: sin seed; contenido del usuario).

## Decisiones de arquitectura

1. **Migración idempotente en dos vías**. Se crea `backend/initdb/03_canciones.sql` (se aplica automáticamente en volúmenes nuevos vía `docker-entrypoint-initdb.d`, orden alfabético) **y** el backend lo ejecuta al arrancar vía `go:embed` + `CREATE TABLE IF NOT EXISTS` (fail-fast como el resto de la inicialización). Esto cubre el hueco real: un volumen `biblia_pgdata` ya inicializado **no** re-ejecuta initdb, y así la tabla `canciones` aparece sin pasos manuales ni comandos destructivos. Sin tabla de migraciones nueva (YAGNI).
2. **Esquema SQL** (constraint de género como CHECK cerrado; longitudes como CHECK de defensa en profundidad, la validación autoritativa vive en el controlador):

   ```sql
   CREATE TABLE IF NOT EXISTS canciones (
     id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     titulo   TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 200),
     cantante TEXT CHECK (cantante IS NULL OR char_length(cantante) <= 200),
     genero   TEXT NOT NULL CHECK (genero IN ('cumbia','pop','himno','alabanzas','adoracion','otros')),
     anio     INTEGER CHECK (anio IS NULL OR (anio >= 1000 AND anio <= 2999)),
     letra    TEXT NOT NULL CHECK (char_length(letra) >= 1)
   );
   CREATE INDEX IF NOT EXISTS canciones_genero_idx ON canciones(genero);
   ```

3. **Contratos REST** (mismo envelope de error `{"error":{"code","message"}}` y mismo envelope de listado que `/versiculos`):
   - `GET /canciones?genero=&limit=&offset=` → 200 `{data, limit, offset, total, next_offset}`. `limit` 1..100 (default 20), `offset` ≥ 0; `genero` opcional, equality contra el enum cerrado (valor inválido → 400 `bad_request`). Orden estable: `titulo, id`.
   - `GET /canciones/{id}` → 200 `{id, titulo, cantante, genero, anio, letra}` o 404 `not_found`. id no entero positivo → 400.
   - `POST /canciones` → 201 `{data: <cancion>}`; 400 `bad_request` con mensaje concreto si: `titulo` vacío o >200; `cantante` >200 (acepta `null`/ausente); `genero` ausente o fuera del enum; `anio` no entero o fuera de 1000..(año actual+1) (acepta `null`/ausente); `letra` vacía o >20000. Body >64 KiB → 413 `payload_too_large` (vía `http.MaxBytesReader`).
   - Cualquier otro método sobre `/canciones*` → 405 con `Allow` (patrón `requireGET` extendido: `requireMethod(w,r,"GET")` y `"POST"`).
4. **CORS**: el middleware actual (`routes/cors.go`) solo cabecelera `Access-Control-Allow-Origin: *` y su comentario lo justifica porque la API era de solo lectura. FEAT-010 introduce POST con `Content-Type: application/json`, que **dispara preflight OPTIONS**. Decisión: extender `withCORS` para responder 204 a OPTIONS con `Access-Control-Allow-Methods: GET, POST, OPTIONS` y `Access-Control-Allow-Headers: Content-Type`, manteniendo `Allow-Origin: *`. Justificación de seguridad escrita en el propio middleware: la API sigue **sin auth ni cookies** (estado puro), por lo que un origen abierto no habilita CSRF (no hay credencial que robar) ni escalation; el control real de escritura es la validación de entrada + límites de tamaño (A04). Se actualiza el comentario del middleware para reflejar la nueva superficie.
5. **Búsqueda difusa en cliente, módulo puro** `frontend/src/lib/busqueda.ts` (sin DOM/React, testeable con `node:assert` como `test-historial.ts`):
   - `normalizarTexto(s)`: `s.normalize("NFD").replace(/\p{Diacritic}/gu,"")` + `toLowerCase()` — cubre acentos y mayúsculas sin mapa manual (el backend ya usa el enfoque de mapa en `models/books.go` para nombres de libro; en cliente se prefiere la normalización nativa Unicode, cero deps).
   - `puntajeCancion(q, c)`: 0 = sin match. Puntaje por campo (`titulo` pesa doble que `cantante`, `genero` pesa 1): substring normalizado → base alta (100/60/20); si no hay substring, tolerancia a typos ligeros vía distancia de edición acotada (Damerau ≤1 para palabras ≥4 letras, ≤2 con aviso de «¿querías decir…?» solo en UI) aplicada a tokens. **Coherente, no forzoso**: query vacía devuelve la lista completa en orden estable; no se ocultan resultados por typos duros — se ordenan por puntaje (estable por `id` en empates).
   - `buscarCanciones(q, lista)`: filtra `puntaje > 0` y ordena por puntaje desc. El hook carga el catálogo completo (paginando `next_offset` hasta agotar, tope duro 1000) una sola vez y filtra en memoria: las canciones son contenido curado de volumen bajo; evita extender el backend con trigramas (pg_trgm sería una dep nueva injustificada).
6. **Párrafos = Concern de presentación, lógica pura cliente**. `dividirParrafos(letra): string[]` vive en `frontend/src/lib/canciones.ts` (split `/\r?\n/`, trim, descarta vacíos). El backend almacena `letra` cruda y no conoce párrafos: así el contrato REST no cambia si mañana cambia la semántica de párrafo, y la función es testeable sin servidor. La ventana proyector recibe `{tipo:"cancion", cancion:{id,titulo,parrafos,indice}}` ya resuelto.
7. **Panel «a proyectar»** `frontend/src/lib/proyectar.ts` — análogo exacto de `historial.ts` pero con semántica de selección: `PANT_TTL_MS = 6 h`, `PANT_MAX = 20`, `purgarExpiradas`, `normalizarProyectar` (valida forma `{c,id…}` y descarta corruptas — el «migration/normalization» del requisito 5), `entradasADedup` (dedup por `cancion.id`, más reciente primero). localStorage key nueva: **`biblia:canciones`** (no se toca `biblia:historial`). El hook `useCanciones` replica el ciclo de vida de `useVersiculo`: purga en hidratación, purga en escritura, `setInterval` 60 s con cleanup, botón limpiar con `window.confirm`.
8. **Protocolo BroadcastChannel extendido retrócompatiblemente**. `MensajeProyector` pasa a unión discriminada de 4 miembros: los dos existentes (`mostrar`, `navegar`) **sin cambios** + `{tipo:"cancion"; cancion: CancionProyector}` + `{tipo:"navegar_cancion"; direccion: -1|1}`. Reglas:
   - La ventana principal `/canciones` (hook `useCanciones`) es la **fuente de verdad**: al seleccionar canción publica `{tipo:"cancion"}` con `indice` del párrafo actual; ↑/↓ en la ventana principal cambian el índice localmente y re-publican.
   - El `/proyector` añade estado `modo: "biblia"|"canciones"`: recibe `{tipo:"cancion"}` → cambia a modo canción y muestra `parrafos[indice]`; su handler de teclado elige el mensaje según el modo (en modo canción publica `navegar_cancion`, no `navegar`), evitando colisión semántica con la navegación de versículos. Escape/doble-cursor/`storage` backup siguen igual.
   - El hook `useVersiculo` ignora los mensajes nuevos (no los reconoce → no op): flujo de Biblia intacto (AC de no regresión).
9. **Rutas y navbar**. Se añade `frontend/src/app/canciones/page.tsx` (App Router, `/canciones`). El navbar es un componente cliente nuevo `Navbar.tsx` (secciones **Biblia** → `/` y **Canciones** → `/canciones`, estado activo con `usePathname`, `<Link>` de next/link) que se renderiza dentro de las dos páginas principales — **no** en `layout.tsx` raíz, para no inyectarlo en `/proyector` (lienzo negro a pantalla completa) ni reestructurar rutas existentes (cambio mínimo).
10. **Ventana proyector desde /canciones**: se extrae el patrón FEAT-008 de `page.tsx` (window.open nombrado `proyectorBiblico`, 1280×720, posición en monitor secundario si `getScreenDetails` lo permite) a `frontend/src/lib/abrirProyector.ts` y `page.tsx` pasa a consumirlo — evita duplicar ~30 líneas y centraliza el protocolo de apertura. Refactor quirúrgico, sin cambio de comportamiento observable.
11. **Registro y documentación**: `REGISTRY.md` registra `Navbar`, `ProyectarPanel`, `CancionSearch` en el mismo PR que los crea (skill frontend-component-reuse); docs Obsidian se actualizan en la compuerta post-merge (skill docs-update-after-merge): `arquitectura.md` (fila canciones en tabla MVC + endpoints), `backend-postgres.md` (tabla de endpoints), `manual-usuario.md` (sección Canciones), `instalacion.md` (nota: la migración es automática vía embed/initdb). Diagrama nuevo `docs/diagramas/feat-010-canciones.drawio` (flujo MVC + secuencia de proyección por párrafos).

## Criterios de aceptación

- **AC1 — Esquema y migración**: tras `docker compose up` (volumen nuevo O existente) la tabla `canciones` existe con el constraint CHECK de género; reinstalar/reiniciar el backend no duplica ni rompe datos (`CREATE TABLE IF NOT EXISTS`). Verificación: `psql -c '\d canciones'` y reinicio del contenedor sin errores.
- **AC2 — POST válido**: `POST /canciones` con payload completo devuelve 201 + `{data: <cancion>}` con `id` asignado; GET posterior lo recupera íntegro (letra con saltos de línea preservados byte a byte).
- **AC3 — POST inválido**: cada campo inválido devuelve 400 `bad_request` con mensaje que nombra el campo: título vacío/>200, género fuera del enum/ausente, año no entero/fuera de rango, letra vacía/>20000, body >64 KiB → 413. Ninguna escritura parcial: la transacción no persiste nada si un campo falla.
- **AC4 — Métodos no permitidos**: PUT/DELETE/PATCH sobre `/canciones*` → 405 con cabecera `Allow`; OPTIONS → 204 con `Access-Control-Allow-Methods: GET, POST, OPTIONS`.
- **AC5 — Listado paginado**: `GET /canciones` respeta `limit` 1..100 (default 20), `offset` ≥ 0, `genero` como equality; `limit=0`, `limit=101`, `offset=-1`, `genero=rock` → 400. Orden estable `titulo, id`; el envelope coincide con el de `/versiculos` (mismo shape que usa el frontend hoy).
- **AC6 — Búsqueda difusa coherente**: dado el catálogo cargado, la query devuelve matches para: acentos ausentes («corazon»→«corazón»), mayúsculas («CUMBIA»→«cumbia»), substring («aman»→«amén»-like), typos ligeros en palabras ≥4 («cumbia»→«cumbia» con 1 delete). Query vacía → lista completa en orden estable. Un typo duro no oculta silenciosamente: ordena por puntaje y muestra aviso «¿querías decir…?» cuando aplica. Tests con `node:assert` (mismo runner que `test-historial.ts`).
- **AC7 — Párrafos**: `dividirParrafos` parte la letra por `\n`/`\r\n`, recorta y descarta vacíos; letra de 1 párrafo → 1 elemento; letra con líneas en blanco intermedias no genera párrafos vacíos; string vacío → `[]` (aunque el backend ya lo rechaza en POST, la función es defensiva).
- **AC8 — Panel «a proyectar»**: añadir canción lo inserta en el panel (máx 20, dedup por id, más reciente primero); expiración TTL 6 h purga en carga y en escritura; timer 60 s purga en vivo; botón limpiar con confirm vacía el panel; clave localStorage `biblia:canciones` no interfiere con `biblia:historial`. Datos corruptos en localStorage no rompen la app (normalización descarta formas inválidas).
- **AC9 — Proyección por párrafos**: clic en canción del panel la selecciona para proyectar; `/proyector` cambia a modo canciones y muestra el párrafo actual; ↑/↓ en la ventana principal o en el proyector cambian **el párrafo** (no la canción); el índice se sincroniza ventana↔proyector vía BroadcastChannel. Escape cierra el proyector como hoy.
- **AC10 — No regresión Biblia**: flujo FEAT-006/008/009 intacto: `/` proyecta versículos, historial 6 h funciona, `/proyector` en modo biblia navega versículos con ↑/↓ y sigue ignorando los mensajes nuevos de canciones. Suite existente pasa sin cambios.
- **AC11 — Navbar**: navbar de dos secciones (Biblia/Canciones) visible en `/` y `/canciones`, **ausente** en `/proyector`; estado activo según `usePathname`; navegación `<Link>` sin recarga completa.
- **AC12 — Límites de tamaño**: títulos ≤200, cantante ≤200, año 1000..(año actual+1), letra ≤20000 aplicados por el **servidor** (autoritativo: 400 por campo inválido, 413 por body >64 KiB antes de parsear). **Enmienda 2026-12-30 (run SF-20261230-007, hallazgo [MENOR] del reviewer)**: la validación de tamaño en el **cliente** queda explícitamente fuera del alcance de FEAT-010 porque no existe formulario de alta en la UI (el alta es solo vía API POST, decisión D registrada en trazabilidad); cuando se implemente un formulario de creación (feature futura), cablear validación cliente con los mismos límites del servidor usando `postCancion` de `frontend/src/lib/api.ts`.
- **AC13 — Sin dependencias nuevas**: `git diff` de `package.json`/`go.mod`/`go.sum` sin entradas nuevas; `go vet ./...`, `gofmt -l`, `npm run lint` y `npm run build` limpios; `python3 .software-factory/pr_check.py` en verde por PR.
- **AC14 — Documentación y diagrama**: `REGISTRY.md` actualizado en el mismo PR que crea los componentes; diagrama `docs/diagramas/feat-010-canciones.drawio` versionado; notas Obsidian actualizadas en la compuerta post-merge.

## Plan de tareas atómicas

Convención de estimación: líneas de diff (adiciones+eliminaciones) excluyendo lockfiles/diagramas. Cada T es un PR independiente o grupo dentro de un PR ≤400 líneas totales; verificar con `python3 .software-factory/pr_check.py` antes de cada PR hacia `main`.

| T | Descripción | Archivos | Diff est. | Agente |
|---|-------------|----------|-----------|--------|
| T1 | Esquema SQL + embed: `03_canciones.sql` (CREATE TABLE IF NOT EXISTS + índice genero) y `embed.go` con `//go:embed initdb/03_canciones.sql`; main.go ejecuta el DDL embedido al arrancar (fail-fast). | `backend/initdb/03_canciones.sql` (nuevo ~25), `backend/schema_embed.go` (nuevo ~20), `backend/main.go` (~10) | ~60 | implement |
| T2 | Modelo + repositorio canciones: `models/cancion.go` (struct Cancion + validación de género/longitudes reutilizable), `models/pgx_cancion_repo.go` (List genero/limit/offset, GetByID, Create; pgx prepared queries `$1..$n`, ErrNoRows→no encontrado). Tests de repositorio con el patrón de `test_helpers_test.go`. | `backend/models/cancion.go` (nuevo ~90), `backend/models/pgx_cancion_repo.go` (nuevo ~130), `backend/models/pgx_cancion_repo_test.go` (nuevo ~120) | ~340 | implement + test |
| T3 | Controlador canciones: `controllers/cancion_controller.go` (envelope `{data,limit,offset,total,next_offset}`, requireMethod GET/POST, validación body con mensajes por campo, MaxBytesReader 64KiB→413, 404/400/405); registro en `routes/routes.go` (mux.Handle `/canciones` + `/canciones/` antes del catch-all `/`) y extensión de `routes/cors.go` (OPTIONS 204 + Allow-Methods/Headers). | `backend/controllers/cancion_controller.go` (nuevo ~150), `backend/controllers/cancion_controller_test.go` (nuevo ~150), `backend/routes/routes.go` (~8), `backend/routes/cors.go` (~12) | ~320 | implement + test |
| T4 | Frontend: tipos y capa datos canciones (`lib/api.ts` +~40: type Cancion, fetchCanciones, fetchCancion, postCancion) + módulos puros `lib/canciones.ts` (dividirParrafos, normalizarTexto) y `lib/busqueda.ts` (puntajeCancion, buscarCanciones) con tests `scripts/test-canciones.ts` y `scripts/test-busqueda.ts` (node:assert, patrón FEAT-009). | `frontend/src/lib/api.ts` (~40), `frontend/src/lib/canciones.ts` (nuevo ~50), `frontend/src/lib/busqueda.ts` (nuevo ~110), `frontend/scripts/test-canciones.ts` (nuevo ~70), `frontend/scripts/test-busqueda.ts` (nuevo ~90) | ~360 | implement + test |
| T5 | Estado cliente canciones: `lib/proyectar.ts` (TTL 6h, máx 20, purga, normalización, dedup — análogo de historial.ts) + `lib/useCanciones.ts` (hook: carga catálogo paginando hasta 1000, purga en hidratación/escritura/timer 60s, selección, publicación BroadcastChannel `{tipo:"cancion"}`, listener `navegar_cancion`) + extensión de `MensajeProyector` en `useVersiculo.ts` (+4 miembros unión, sin cambio de comportamiento) + `abrirProyector.ts` extraído de `page.tsx`. | `frontend/src/lib/proyectar.ts` (nuevo ~90), `frontend/src/lib/useCanciones.ts` (nuevo ~140), `frontend/src/lib/useVersiculo.ts` (~15), `frontend/src/lib/abrirProyector.ts` (nuevo ~35), `frontend/src/app/page.tsx` (~20) | ~300 | implement + test |
| T6 | Vistas: `components/Navbar.tsx` (nuevo, 2 secciones, usePathname), `components/CancionSearch.tsx` (nuevo, input + puntaje + aviso «¿querías decir…?»), `components/ProyectarPanel.tsx` (nuevo, panel izquierdo + limpiar con confirm), `app/canciones/page.tsx` (nuevo, composición MVC cliente) y registro en `REGISTRY.md` (mismo PR). | 4 componentes nuevos (~60 c/u) + `REGISTRY.md` (~15) | ~260 | implement |
| T7 | Proyector canciones: `app/proyector/page.tsx` añade estado `modo` y render de parrafos; `useProyector.ts` (+~40: modo, aplicarCancion, teclado según modo); no se toca `proyector.html` raíz. Verificación manual AC9 + suite completa. | `frontend/src/app/proyector/page.tsx` (~50), `frontend/src/lib/useProyector.ts` (~40) | ~90 | implement + test |
| T8 | Cierre: `docs/diagramas/feat-010-canciones.drawio` (nuevo), actualizaciones Obsidian post-merge (`arquitectura.md`, `backend-postgres.md`, `manual-usuario.md`, `instalacion.md`), `STATUS.md`/trace.py, ejecución de las 6 auditorías paralelas y PR final. | docs + diagrama (excluidos del límite de 400 por ser diagrama/docs) | ~200 docs | implement + reviewer |

**Presupuesto total estimado: ~1630 líneas de diff en 6–8 PRs**; cada PR por debajo de 400 totales y 150/archivo diff. T2+T3 y T4+T5 pueden agruparse en un solo PR si el pr_check lo permite; T1 va primero (bloquea T2/T3).

## Riesgos y preguntas abiertas

1. **Volumen Postgres ya inicializado**: initdb no re-ejecuta sobre `biblia_pgdata` existente. **Recomendación (adoptada en D1)**: doble vía — embed `go:embed` + DDL idempotente en el arranque del backend; no pedir al usuario que destruya el volumen (comando destructivo prohibido sin confirmación).
2. **CORS abierto pasa de solo-lectura a con-escritura**: `Access-Control-Allow-Origin: *` + POST permite que cualquier origen publique canciones en una instancia expuesta. **Recomendación**: aceptable solo en despliegue local/lan (misma postura que FEAT-006, documentada en el middleware); si se expone fuera de LAN, restringir `Allow-Origin` a un origen configurable por env `ALLOWED_ORIGIN` en una feature futura (fuera de alcance aquí).
3. **Tolerancia a typos sin dependencias**: la distancia de edición acotada (Damerau ≤1/≤2) es más limitada que Fuse.js/Lunr. **Recomendación**: implementación propia acotada (módulo puro testeable, cero deps); si la UX resulta insuficiente, evaluar dep futura con justificación explícita — nunca ahora.
4. **Rate limiting inexistente en el repo**: POST abre superficie de escritura no acotada. **Recomendación**: no introducir patrón nuevo sin justificación (regla del repo); dejarlo como hardening futuro si la API se expone; límite de body 64 KiB + límites de campo mitigan el peor caso.
5. **Seed de canciones**: ¿sembrar canciones de ejemplo? **Recomendación**: sin seed (contenido del usuario; un seed inventado ensucia la búsqueda difusa y contradice el «contenido curado» del requisito). Opcional futuro vía `04_seed_canciones.sql` si el usuario lo pide.

## Seguridad (OWASP Top 10)

- **A01 Broken Access Control**: sin auth por diseño (herramienta local); la superficie de escritura se limita a POST validado; los métodos no listados → 405 (AC4). No se expone DELETE/PUT sin requisito.
- **A02 Cryptographic Failures**: no se manejan secretos nuevos; DSN por env como hoy; sin datos personales además de `cantante` (nombre artístico público).
- **A03 Injection**: **solo consultas preparadas** pgx (`$1..$n`), nunca concatenación de SQL; `genero` validado contra la lista cerrada antes de parameterizar; el CHECK de la DB es segunda barrera. Cero HTML sin escapar en React (XSS reflejado/almacenado mitigado por render de texto plano de Next.js).
- **A04 Design/Insecure**: longitudes máximas aplicadas servidor+cliente (título 200, cantante 200, letra 20000, año 1000..actual+1); body >64 KiB → 413 vía `http.MaxBytesReader`; paginación 1..100 impide lectura masiva accidental.
- **A05 Security Misconfiguration**: CORS documentado con su justificación de escritura (D4); sin headers nuevos innecesarios; `go vet`/lint limpios como compuerta.
- **A06/A07/A08/A09/A10**: sin componentes nuevos de terceros, sin deserialización de código, sin dependencias (AC13); sin datos de auditoría sensibles; sin peticiones salientes nuevas. La validación de forma en `normalizarProyectar` trata localStorage como entrada no confiable (datos corruptos → descarte, no crash).

## Verificación final

- Comandos: `go vet ./...`, `gofmt -l backend`, `go test ./...`, `npm run lint`, `npm run build`, `node scripts/test-*.ts`, `python3 .software-factory/pr_check.py`, 6 auditorías paralelas (skill parallel-quality-audits), compuerta `@reviewer`.
- Trazabilidad: registrar fases en `.software-factory/runs/SF-20261230-007.json` vía `trace.py`; estado `propuesta` → `aprobada` al cerrar el review gate.
