---
title: Arquitectura del Sistema (MVC)
tags: [arquitectura, mvc, golang, nextjs]
---

# Arquitectura del Sistema

Este proyecto sigue el patrón **MVC (Modelo-Vista-Controlador)**:

- **Modelo (`backend/models/`)**: Entidades de dominio, validaciones y acceso a datos en Go.
- **Controlador (`backend/controllers/` y `backend/routes/`)**: Handlers HTTP en Go, validación de entrada (OWASP Top 10) y orquestación.
- **Vista (`frontend/`)**: Interfaz de usuario en Next.js (React/TypeScript).

## Documentación Relacionada
- [[instalacion]]
- [[manual-usuario]]
- Diagramas en `docs/diagramas/` (`.drawio`).

## Backend Go + Postgres 16 (FEAT-003) — Anexo

Flujo MVC del backend que sirve los **31.104 versículos RVR1960** (66 libros) desde Postgres 16. Documentación de la API con JSON real capturado vía curl: [[backend-postgres]]. Diagrama: `docs/diagramas/backend-postgres.drawio`.

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Modelo** | `backend/models/pgx_verse_repo.go` | Acceso a datos con `pgx/v5` (consultas preparadas, sin interpolación de SQL). `List(offset, limit)`, `CountTotal()`, `FindByChapter(libro, capitulo)`. |
| **Controlador** | `backend/controllers/versiculo_controller.go` | Validación de entrada (OWASP: límites `limit` 1–100, paths codificados), envelope de lista `{"data","limit","offset","total","next_offset"}`, errores JSON `{"error":{"code","message"}}`, charset `application/json; charset=utf-8`. |
| **Controlador** | `backend/controllers/health_controller.go` | `GET /health` → 200 JSON; otros métodos → 405 JSON con cabecera `Allow: GET`. |
| **Rutas** | `backend/routes/routes.go` | `routes.NewRouter(repo)` — DI del repositorio; `/health`, `/versiculos`, `/versiculos/{libro}/{capitulo}`. |
| **Bootstrap** | `backend/main.go` | DSN desde `DATABASE_URL` (fallback `postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable`), puerto desde `BACKEND_PORT` (default 8080). |
| **Infra** | `backend/docker-compose.yml`, `backend/initdb/` | Postgres 16 (`biblia_db`); initdb: `01_schema.sql` (PK compuesta `libro, capitulo, versiculo`) + `02_seed.sql` (`COPY FORMAT csv` con `DISTINCT ON` para las 106 claves duplicadas del CSV). |

**Vista (frontend Next.js)**: consume esta API vía `NEXT_PUBLIC_API_URL` desde FEAT-006 (ver anexo siguiente); el contrato JSON está fijado en [[backend-postgres]].

## Frontend Next.js (FEAT-006) — Anexo

Visor de versículos MVC en Next.js 15 / React 19 (puerto 3000) que consume la API Go del anexo anterior. El backend añade CORS de solo lectura (`backend/routes/cors.go`: `Access-Control-Allow-Origin: *` en todas las respuestas; los métodos no GET siguen 405), por lo que el navegador llama directamente a `:8080` sin proxies ni rewrites.

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Modelo (datos)** | `frontend/src/lib/api.ts` | Tipo `Versiculo` y funciones `fetchVersiculo` / `fetchCapitulo` contra `NEXT_PUBLIC_API_URL` (default `http://localhost:8080`); desenvuelven el envelope `{versiculos:[...]}`. |
| **Modelo (lógica pura)** | `frontend/src/lib/historial.ts` | FEAT-009: módulo del historial **sin dependencias de DOM/React**: tipo `EntradaHistorial { v, ts }`, `HIST_TTL_MS` (6 h), `HIST_MAX` (20), `purgarExpiradas`, `normalizarHistorial` (migra el formato antiguo `Versiculo[]` → `{v, ts}[]` sin pérdida), `entradasADedup` (más reciente primero, corte a 20) y `mismaClave`. Cubierto por `frontend/scripts/test-historial.ts`. |
| **Controlador (estado)** | `frontend/src/lib/useVersiculo.ts` | Hook cliente: búsqueda, navegación ↑/↓ con salto entre capítulos (↑ en versículo 1 → último del capítulo anterior; ↓ en el último → versículo 1 del siguiente, máximo obtenido de `GET /versiculos/{libro}/{capitulo}`), historial con estado interno `entradas: EntradaHistorial[]` y `historial` derivado vía `useMemo` (API pública intacta); TTL 6 h con purga al cargar, al escribir y timer de 60 s; `limpiarHistorial` vacía estado + `localStorage` (`biblia:historial`) — solo registra búsquedas explícitas; la navegación con flechas no registra (FEAT-007), estado actual en `biblia:actual`. Las flechas se ignoran mientras el foco está en un `<input>` (comportamiento nativo). Fuente única del protocolo del proyector (FEAT-008): `ACTUAL_KEY`, `CANAL_PROYECTOR`, tipo `MensajeProyector` y `publicarProyector` se exportan desde aquí; `mismaClave` vive en `./historial` (FEAT-009) y se reexporta por compatibilidad. |
| **Vista** | `frontend/src/app/page.tsx` | Pantalla principal: `HistoryPanel` (izquierda) + `VerseForm` + `VerseDisplay`. |
| **Controlador (estado)** | `frontend/src/lib/useProyector.ts` | Hook cliente del proyector (FEAT-008): hidrata el estado desde `localStorage`, se suscribe a `BroadcastChannel("proyectorBiblico")` con respaldo por evento `storage` (deduplicación con `mismaClave`) y gestiona el teclado (`Escape` cierra la ventana; `↑`/`↓` publican navegación hacia la ventana principal). |
| **Vista** | `frontend/src/app/proyector/page.tsx` | `/proyector`: proyector/monitor externo, solo presentación (lienzo negro, cursor oculto que el doble clic alterna, aviso pulsante «Esperando versículo…»); todo el estado y la sincronización los concentra `useProyector` (FEAT-008). |
| **Componentes** | `frontend/src/components/{VerseForm,HistoryPanel,VerseDisplay}.tsx` | Presentacionales, registrados en `frontend/src/components/REGISTRY.md` (skill `frontend-component-reuse`). FEAT-009: `HistoryPanel` acepta la prop opcional `onLimpiar` y renderiza el botón «Eliminar historial» solo con ≥1 entrada (con `window.confirm`). |
| **Pruebas** | `frontend/scripts/test-historial.ts` | FEAT-009: 12 casos adversariales de lógica pura (TTL en el borde exacto 6 h, migración del formato antiguo, arrays mixtos, `ts` futuro, `NaN`, dedup golden) ejecutados con `node scripts/test-historial.ts` (type stripping nativo de Node ≥22; sin framework ni dependencias nuevas). |

## Canciones — Cancionero (FEAT-010) — Anexo

Cancionero de canciones con registro (título, cantante opcional, género enum cerrado, año opcional, letra multi-párrafo), búsqueda difusa coherente **100 % cliente** y proyector reutilizando el canal de FEAT-008. Contrato HTTP completo en [[backend-postgres]] (sección canciones). Diagrama: `docs/diagramas/backend-postgres.drawio`.

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Modelo (datos)** | `backend/models/cancion.go` | Tipo `Cancion` (Cantante/Anio opcionales como `*string`/`*int`; enum de género validado en el controlador y reforzado con CHECK en DB, spec D2) e interfaz `CancionRepository` (MVC: el controlador depende solo del contrato). |
| **Modelo (acceso a datos)** | `backend/models/pgx_cancion_repo.go` | Implementación `pgx/v5` con consultas preparadas (sin interpolación de SQL); orden estable por `titulo, id`. |
| **Controlador (HTTP)** | `backend/controllers/cancion_controller.go` | `GET /canciones` (listado paginado `limit`/`offset`/`genero` → 400 con mensajes exactos), `GET /canciones/{id}` (400 id no positivo/no numérico, 404 `not_found`, 405 con `Allow: GET`), `OPTIONS` → 204, `PUT`/`DELETE` → 405. |
| **Controlador (HTTP)** | `backend/controllers/cancion_controller_create.go` | `POST /canciones`: validación de entrada (título 1–200 runes, género enum cerrado `cumbia/pop/himno/alabanzas/adoracion/otros`, letra 1–20000, cantante ≤200, año 1000–añoActual+1), body >64 KiB → 413 `payload_too_large`, 201 + `Location: /canciones/{id}`. |
| **Rutas** | `backend/routes/routes.go` | Monta `/canciones` y `/canciones/` solo cuando existe `cancionRepo` (inyección condicional; las rutas de versículos no se ven afectadas, AC10). |
| **Modelo (lógica pura)** | `frontend/src/lib/busqueda.ts` | FEAT-010: búsqueda difusa **sin DOM** (spec D5): normalización NFD + strip de diacríticos + lowercase, substring sobre base alta, tolerancia a typos vía Damerau ≤1 acotado a palabras de ≥4 letras, pesos por campo (título pesa doble que cantante; el match por typo vale la mitad del substring). Query vacía/solo espacios → `[]` (FEAT-017). Cubierta por `frontend/scripts/test-busqueda.ts`. |
| **Modelo (lógica pura)** | `frontend/src/lib/canciones.ts` | `dividirParrafos(letra)`: agrupa bloques maximal de líneas no vacías — el separador de párrafo es ≥1 línea en blanco; trim por línea y CRLF→LF (FEAT-013 D1). Cada párrafo es un string único con \\n internos que el proyector preserva con `white-space: pre-line` (D2). |
| **Modelo (estado puro)** | `frontend/src/lib/cancionEstado.ts` | Helpers deterministas del panel «a proyectar» (spec D7): clave `biblia:canciones` (aislado de `biblia:historial`, AC8), tope de catálogo 1000, paginación 100, resolución de canción → forma del proyector, persistencia/hidratación bajo `CANCION_ACTUAL_KEY` + `MODO_PROYECTOR_KEY`. |
| **Modelo (canal/teclado)** | `frontend/src/lib/cancionCanal.ts` | Módulo plano (sin React) del `BroadcastChannel(CANAL_PROYECTOR)` para canciones: emisión de `{tipo:"cancion"}`, canal perezoso, doble vía con evento `storage`, escucha de `navegar_cancion` y teclado ↑/↓. |
| **Controlador (estado)** | `frontend/src/lib/useCanciones.ts` | Hook cliente: catálogo, panel «a proyectar» con borrado y auto-expiración 6 h (reutiliza `proyectar.ts` de FEAT-009), navegación por párrafos con flechas ↑/↓ e hidratación al montar (opción B del spec). |
| **Vista** | `frontend/src/app/canciones/page.tsx` | Pantalla `/canciones`: buscador, listado paginado, panel izquierdo «a proyectar» con borrado, botón proyectar. |
| **Componentes** | `frontend/src/components/{CancionSearch,Navbar}.tsx` | `CancionSearch` (entrada de búsqueda con debounce) y `Navbar` (Biblia/Canciones, renderizada solo desde `/` y `/canciones`, ausente en `/proyector` — AC11/D9); registrados en `frontend/src/components/REGISTRY.md`. |
| **Pruebas** | `frontend/scripts/test-busqueda.ts`, `frontend/scripts/e2e-cdp.ts` | Lógica pura de búsqueda difusa (acentos, mayúsculas, substrings, typos ligeros; query vacía → `[]` desde FEAT-017) y E2E real vía CDP con Chrome headless (contratos de la API y flujo de proyección). |

## Formulario de alta de canción (FEAT-011) — Anexo

Formulario «Nueva canción» en la columna derecha de `/canciones` (spec: `docs/specs/FEAT-011-alta-cancion.md`). La validación cliente es mínima (HTML5); el servidor es autoritativo (AC5). El UNIQUE en `titulo` se implementó en FEAT-012 (anexo siguiente).

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Vista** | `frontend/src/components/CancionForm.tsx` | Formulario presentacional (147 líneas): título (requerido, ≤200), cantante (opcional, ≤200), género (select cerrado), año (1000–añoActual+1), letra (requerida, ≤20000); guarda de doble submit (`guardando` + botón deshabilitado, «Guardando…»); mensaje de error del servidor íntegro (`role="alert"`); éxito → reset + confirmación `aria-live` (AC4). Registrado en `frontend/src/components/REGISTRY.md`. |
| **Modelo (datos)** | `frontend/src/lib/api.ts` | `postCancion`: POST `/canciones` con timeout cliente de 10 s vía `AbortController` (D-SD-2); los errores HTTP se propagan intactos; envelope `{data}` esperado. |
| **Modelo (lógica pura)** | `frontend/src/lib/cancionEstado.ts` | `construirNuevaCancion` + `GENEROS_CANCION`: payload tipado `NuevaCancion` (trim/defaults) antes del POST. |
| **Controlador (estado)** | `frontend/src/lib/useCanciones.ts` | `crear`: separa el éxito del POST del fallo de recarga del catálogo (console.warn no bloqueante); el envío nunca usa `fetch` directo desde la vista (AC3/MVC). |
| **Pruebas** | `frontend/scripts/test-alta-{contrato,defectos,e2e}.ts` | Harnesses de contrato 400/413/201, de casos borde y E2E (se ejecutan con `node scripts/...` desde `frontend/`, type stripping nativo de Node ≥22). |

## Unicidad de título y contrato 409 (FEAT-012) — Anexo

UNIQUE en `canciones.titulo` (spec: `docs/specs/FEAT-012-unique-titulo.md`). La unicidad es **exacta byte a byte** (D4, colación `en_US.utf8` de la BD; no se normaliza mayúsculas/acentos). Cadena MVC del error: índice único en DB → traducción a sentinela de dominio en el modelo → mapeo HTTP 409 en el controlador (ninguna capa superior conoce SQLSTATE).

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Modelo (esquema)** | `backend/initdb/03_canciones.sql:18` | `CREATE UNIQUE INDEX IF NOT EXISTS canciones_titulo_uniq ON canciones (titulo)` — fuente de verdad de la unicidad (idempotente; cubre volúmenes ya inicializados vía `backend/schema_embed.go`, doble vía initdb + embed de FEAT-010 D1). |
| **Modelo (dominio)** | `backend/models/cancion.go:13` | Sentinela `ErrTituloDuplicado` («ya existe una canción con ese título»): el controlador depende solo del contrato de dominio, no del driver. |
| **Modelo (acceso a datos)** | `backend/models/pgx_cancion_repo.go:105-110` | `wrapCreateError` traduce SQLSTATE `23505` al sentinela con `%w` doble (D5); cualquier otro error del driver se propaga sin cambios. |
| **Controlador (HTTP)** | `backend/controllers/cancion_controller_create.go:50-56` | `errors.Is(err, models.ErrTituloDuplicado)` → **409 `conflict`** con envelope estándar, ANTES del fallback 500 genérico. |
| **Arranque (fail-fast)** | `backend/main.go:38-42` | Si la tabla ya tiene duplicados, el DDL embebido falla (`23505`) y `log.Fatalf` aborta el arranque (D2/H2; reproducido con BD scratch: `exit code: 1`). |
| **Pruebas (backend)** | `backend/controllers/cancion_controller_post_test.go:153`, `backend/models/pgx_cancion_repo_crud_integration_test.go:110-128` | Unitario del mapeo 409 (AC3/AC8) e integración del índice único contra BD real (AC8). |
| **Pruebas (contrato)** | `frontend/scripts/test-alta-contrato.ts` | Harness del POST `/canciones`: **15 casos** (201/400/409/413), exit 0; se ejecuta con `node scripts/test-alta-contrato.ts` desde `frontend/`. |

Deduplicación controlada (migración de BDs con duplicados pre-FEAT-012): `DELETE FROM canciones WHERE id NOT IN (SELECT MIN(id) FROM canciones GROUP BY titulo);` — valida que se conserva el id mínimo por título y que `'a'`/`'A'` permanecen separadas (probado contra tabla scratch, 2026-12-31). Capturas verbatim del contrato 409 en [[backend-postgres]], sección FEAT-012.

## Caja de vista previa del párrafo a proyectar (FEAT-015) — Anexo

Caja de previsualización en `/canciones` que muestra en vivo el párrafo que se proyectará en la segunda pantalla (spec: `docs/specs/FEAT-015-caja-preview-parrafo.md`). Componente **función pura de props, sin estado propio**: la fuente única de verdad es `useCanciones` (mismo `parrafos`/`indice` que la línea «Actual:» y `/proyector`), por lo que la navegación originada en la ventana proyector se refleja en vivo (AC2).

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Vista (componente)** | `frontend/src/components/PreviewParrafo.tsx` (52 líneas) | Props reales `{parrafos, indice, hayCancion}`; hints D4(a) sin canción / D4(b) sin párrafos; sin el literal «Actual:» (D5, no rompe `test-limpiar-e2e.ts:96-98`); `aria-live` para lectores de pantalla (AC7); XSS se previene solo con el escaping de React (D6: prohibido `dangerouslySetInnerHTML`/`innerHTML`/`eval`). Registrado en `frontend/src/components/REGISTRY.md`. |
| **Vista (página)** | `frontend/src/app/canciones/page.tsx` (+4 líneas) | Renderiza `<PreviewParrafo>` con los datos ya existentes del hook; sin nueva lógica. |
| **Modelo (estado puro)** | `frontend/src/lib/cancionEstado.ts:111-115` | Hardening D8: `Number.isFinite` (en vez de `typeof`) en el clamp de `restaurarActual` — acota también `NaN` y `±Infinity`, que satisface `typeof === "number"` y se propagaría a la UI. |
| **Pruebas (lógica pura)** | `frontend/scripts/test-preview-parrafo.ts` | **20 casos**: contrato `dividirParrafos` (AC4), clamp defensivo AC5/D8 (NaN, +Infinity, no numéricos), ruta de datos AC4→AC1, sweep estático de sinks XSS (AC6). Se ejecuta con `node scripts/test-preview-parrafo.ts` desde `frontend/`. |
| **Pruebas (e2e render)** | `frontend/scripts/test-preview-render-e2e.ts` | 6 casos de render en navegador (AC1/AC2/AC3/AC6-render/AC7) vía CDP. |
