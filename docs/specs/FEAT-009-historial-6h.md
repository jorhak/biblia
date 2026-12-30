---
title: "FEAT-009 — Botón «Eliminar historial» + expiración de 6 h"
feature: FEAT-009
run: SF-20261230-006
fecha: 2026-12-30
estado: aprobada
tags: [spec, frontend, nextjs, localStorage, ttl, historial]
---

# FEAT-009 — Botón «Eliminar historial» + expiración de 6 h

## Objetivo
Dar control total del historial al usuario: botón **«Eliminar historial»** en el panel izquierdo y **expiración automática a las 6 horas** de cada entrada, sin romper la API pública del hook ni introducir dependencias nuevas.

## Decisiones de arquitectura
1. **Estado interno enriquecido**: `useVersiculo` pasa a guardar `entradas: EntradaHistorial[]` (`{ v, ts }`); el valor público `historial: Versiculo[]` se deriva con `useMemo`, de modo que consumidores como `useProyector`/vistas no cambian (API pública intacta).
2. **Lógica pura en `frontend/src/lib/historial.ts`** (sin DOM/React): TTL (`HIST_TTL_MS = 6 h`), migración/normalización del formato antiguo, dedup y corte a `HIST_MAX = 20`. Testeable con `node:assert` (type stripping nativo de Node ≥22) sin framework de testing ni deps nuevas.
3. **Migración sin pérdida**: `normalizarHistorial` convierte el formato antiguo `Versiculo[]` → `{v, ts}[]` (ts = momento de la carga) al restaurar; arrays mixtos conviven.
4. **Purga en tres puntos**: al cargar (hidratación), al escribir y con un `setInterval` de 60 s con cleanup — así la expiración es visible aunque el usuario no recargue.
5. **`mismaClave`** se movió a `historial.ts` y se reexporta desde `useVersiculo.ts` por compatibilidad de imports.
6. **tsconfig**: `allowImportingTsExtensions: true` (seguro con `noEmit: true`) para permitir importar `.ts` con extensión explícita desde `scripts/`.

## Criterios de aceptación
- **AC1**: botón «Eliminar historial» visible solo con ≥1 entrada; con `window.confirm` limpia estado + `localStorage` (`biblia:historial`).
- **AC2**: entradas expiran 6 h tras registrarse (purga al cargar, al escribir y timer de 60 s).
- **AC3**: migración del formato antiguo `Versiculo[]` → `{v, ts}[]` sin pérdida.
- **AC4**: máximo 20 entradas, más reciente primero.
- **AC5**: sin regresiones (búsqueda, flechas ↑/↓, sync proyector).
- **AC6**: lógica pura testeable sin dependencias nuevas.

## Tareas atómicas
| # | Tarea | Archivos objetivo | Verificación |
| :-- | :-- | :-- | :-- |
| T1 | Módulo puro del historial (TTL, normalización, dedup) | `frontend/src/lib/historial.ts` | `node scripts/test-historial.ts` |
| T2 | Hook: estado `entradas`, purga, `limpiarHistorial` | `frontend/src/lib/useVersiculo.ts` | `npx tsc --noEmit`, smoke :3000 |
| T3 | Botón destructivo en el panel | `frontend/src/components/HistoryPanel.tsx`, `page.tsx` | smoke + auditoría UI en vivo |
| T4 | Casos adversariales + registro + docs | `frontend/scripts/test-historial.ts`, `REGISTRY.md`, `docs/` | 12/12 casos; skill docs-update-after-merge |

## Verificación (evidencia real)
- `npm run lint` ✔ 0 errores; `node scripts/test-historial.ts` ✔ 12/12; `npx tsc --noEmit` exit 0; smoke `:3000` y `:8080/health` → 200; búsqueda end-to-end `S. Juan 3:16` correcta.
- 6 auditorías en paralelo (Seguridad OWASP, UX, UI, Arquitectura MVC, System Design, Patrones): todas APPROVE/SEGURO, 0 bloqueantes. Review gate final: **APPROVE**.
- Desviación de tamaño de PR (426>400 total; `test-historial.ts` 178>150): excepción aprobada por el usuario el 2026-12-30 (precedente FEAT-006; ERROR.md #10). El error de hidratación reportado resultó ambiental (extensión Dark Reader; ERROR.md #9).