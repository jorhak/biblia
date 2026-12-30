---
title: "FEAT-006 — Frontend visor de versículos"
feature: FEAT-006
run: SF-20261230-003
fecha: 2026-12-30
estado: aprobada
tags: [spec, frontend, nextjs, cors]
---

# FEAT-006 — Frontend visor de versículos

## Objetivo
Pantalla principal que consuma la API de versículos del backend (`:8080`) con inputs **libro/capítulo/versículo**, navegación por teclado ↑/↓ entre versículos, **historial** a la izquierda y una **segunda pantalla de proyección** (`/proyector`) para proyector/monitor externo.

## Decisiones de arquitectura
1. **CORS en backend (middleware)**: la API es solo-lectura GET; se añade middleware que emite `Access-Control-Allow-Origin: *` (y `Allow: GET` en 405 ya existe). Alternativa descartada: rewrites de Next.js (acopla el proxy al hosting del frontend).
2. **MVC**: el backend ya separa controllers/models/routes; el frontend sigue el patrón App Router de Next.js con `src/lib/api.ts` (capa de datos cliente) y componentes presentacionales en `src/components/`.
3. **Estado entre pantallas**: el versículo actual se persiste en `localStorage` (`biblia:actual`); `/proyector` lo lee y se sincroniza en vivo vía evento `storage` (cambia entre pestañas sin estado compartido en servidor).
4. **Navegación ↑/↓**: ↑ = versículo−1, ↓ = versículo+1. En el versículo 1 con ↑ y capítulo>1 → salta al **último versículo del capítulo anterior** (se obtiene con `GET /versiculos/{libro}/{capitulo}` para conocer el máximo). En el último versículo del capítulo con ↓ → versículo 1 del capítulo siguiente. Si el target del evento es un `<input>`, el navegador conserva su comportamiento nativo (no se navega mientras se edita).
5. **Historial**: `localStorage` `biblia:historial`, máximo 20 entradas, más reciente primero, sin duplicados consecutivos; clic en una entrada navega a ese versículo.
6. **Sin dependencias nuevas**: Next 15 + React 19 ya declarados; no se añade framework de testing frontend (validación: `npm run build`, `npm run lint` + smoke manual documentado).

## Criterios de aceptación
- **AC1**: `/` muestra inputs libro (texto), capítulo (número), versículo (número) + botón Buscar; Enter en cualquier input dispara la búsqueda.
- **AC2**: éxito muestra `LIBRO cap:VER — texto`; error muestra el `message` del envelope `{"error":{"code","message"}}` (404 libro inexistente, etc.).
- **AC3**: ↑/↓ navegan ±1 versículo con salto entre capítulos según la decisión 4.
- **AC4**: historial izquierdo ≤20 entradas, persistente (recarga), clic navega.
- **AC5**: `/proyector` muestra el versículo actual en texto grande centrado; se abre desde `/` y se sincroniza en vivo.
- **AC6**: backend responde `Access-Control-Allow-Origin: *` en GET; prueba Go en rojo→verde (test-first).
- **AC7**: `go test ./...`, `npm run build`, `npm run lint` en verde; `pr_check.py` ≤400 líneas.
- **AC8**: componentes reutilizables registrados en `frontend/src/components/REGISTRY.md`.

## Tareas atómicas
| # | Tarea | Archivos objetivo | Verificación |
| :-- | :-- | :-- | :-- |
| T1 | Middleware CORS + test Go (rojo→verde) | `backend/routes/routes.go` (o nuevo `backend/routes/cors.go`), `backend/routes/*_test.go` | `go test ./routes/` |
| T2 | Cliente API + tipos | `frontend/src/lib/api.ts` | `npm run build` |
| T3 | Componentes UI (inputs, versículo, historial, proyector) | `frontend/src/components/*.tsx` | `npm run lint` |
| T4 | Páginas `/` y `/proyector` + navegación teclado | `frontend/src/app/page.tsx`, `frontend/src/app/proyector/page.tsx` | build + smoke |
| T5 | Registro de componentes + docs | `REGISTRY.md`, `docs/manual-usuario.md` | skill docs-update-after-merge |

## Fuera de alcance
Búsqueda de texto, varios versículos simultáneos, autenticación, SSR de datos (todo cliente-side), i18n.