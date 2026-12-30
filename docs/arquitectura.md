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
