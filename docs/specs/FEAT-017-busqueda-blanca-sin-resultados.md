---
title: "FEAT-017 — Búsqueda de canciones: input en blanco no muestra resultados"
tags: [frontend, busqueda, ux]
estado: propuesta
fecha: 2026-12-31
feature: FEAT-017
run: SF-20261231-007
---

# FEAT-017 — Búsqueda de canciones: input en blanco no muestra resultados

## Petición del usuario (verbatim)

> «que no se muestren los resultados si no se tiene nada en el input de busqueda de cancion. que solo se muestren cuando se las busca, si esta en blanco no debe mostrar nada.»

## Alcance / no-alcance

- **Alcance**: pantalla `/canciones`, buscador de canciones (`CancionSearch` + modelo puro `lib/busqueda.ts`). Con el input en blanco (vacío o solo espacios) **no se muestra nada** de resultados: ni lista, ni contador «N resultados», ni avisos.
- **No-alcance**: historial de versículos (`HistoryPanel`, `/`), backend Go, otros buscadores. La spec FEAT-010 queda como historia inmutable (precedente FEAT-013 D6): esta feature **reemplaza** su decisión «query vacía → lista completa» por petición explícita del usuario.

## Decisiones

- **D1 — Cambio en la capa de modelo (MVC)**: `buscarCanciones(q, lista)` devuelve `[]` cuando `normalizarTexto(q).trim()` está vacío (`frontend/src/lib/busqueda.ts:95-103`, hoy `if (!qn) return [...lista]`). Fuente única de verdad: la UI deja de renderizar resultados sola, sin lógica extra de display. `puntajeCancion` no cambia (su contrato interno de query vacía queda fuera del camino de búsqueda).
- **D2 — Mensaje «Aún no hay canciones en el catálogo.»** (`frontend/src/components/CancionSearch.tsx:75-77`): su condición actual (`resultados.length === 0 && !q.trim()`) pasaría a dispararse con input en blanco teniendo catálogo no vacío (texto falso). Se acota a `catalogo.length === 0 && !cargando && !error`. Con input en blanco y catálogo no vacío → **no se renderiza nada** (contador y lista ya están gateados por `resultados.length > 0`, línea 78).
- **D3 — Solo-espacios equivale a blanco**: se mantiene el `.trim()` existente (consistente con el caso 3 del harness y con `sugerirTitulo`, que ya devuelve `null` con query vacía, `busqueda.ts:133-134`).
- **D4 — Pruebas (test-first)**: reescribir los casos (2) y (3) de `frontend/scripts/test-busqueda-fixtures.ts:52-65` para esperar `[]` con `""` y `"   "`. Los casos (14)-(18) de `test-busqueda.ts` siguen siendo válidos sin cambio (usan queries no vacías o la coherencia `vacio || sugerencia===null`, que se cumple más aún con la nueva semántica). Sin e2e nuevo: el harness puro cubre el contrato; la verificación de UI se hace con el dev server (:3000) y `npm run lint`/`build`.
- **D5 — Documentación post-merge** (compuerta `docs-update-after-merge`): `docs/manual-usuario.md:137` («Con query vacía muestra la lista completa» → nueva semántica), `docs/arquitectura.md:60` y `:67` (filas de `busqueda.ts` y pruebas), `frontend/src/components/REGISTRY.md:16` (descripción de `CancionSearch`).

## Criterios de aceptación

- **AC1 (normal)**: `buscarCanciones("", catalogo)` y `buscarCanciones("   ", catalogo)` devuelven `[]` (D1/D3).
- **AC2 (no regresión)**: el resto de la suite de búsqueda (casos 1, 4-18) pasa sin cambios de semántica; `node scripts/test-busqueda.ts` → OK.
- **AC3 (UX)**: con el input en blanco no se renderiza lista ni contador; al escribir, los resultados aparecen filtrados en vivo; al vaciar el input, el área de resultados vuelve a estar vacía.
- **AC4 (borde)**: «Aún no hay canciones en el catálogo.» solo se muestra si el catálogo está realmente vacío (D2); no aparece con input en blanco teniendo canciones.
- **AC5 (no regresión)**: `sugerirTitulo` («¿querías decir…?») mantiene su comportamiento (null con query vacía, `busqueda.ts:133-134`).
- **AC6 (estándar PR)**: verificación con `python3 .software-factory/pr_check.py` (diff fuente muy por debajo de 400/PR; harnesses excluidos del límite de PR por decisión del usuario).

## Contrato MVC

| Capa | Archivo | Cambio |
| :--- | :--- | :--- |
| Modelo (lógica pura) | `frontend/src/lib/busqueda.ts:95-103` | `buscarCanciones`: query vacía/solo espacios → `[]`; actualizar JSDoc `:93-94` y cabecera `:1-4` |
| Vista (UI) | `frontend/src/components/CancionSearch.tsx:75-77` | Acotar mensaje de catálogo vacío a `catalogo.length === 0`; comentario FEAT-017 |
| Pruebas | `frontend/scripts/test-busqueda-fixtures.ts:52-65` | Casos (2)-(3) esperan `[]` |

## Tareas atómicas

| # | Rol | Tarea | Archivos | Líneas est. |
| :-- | :--- | :--- | :--- | :--- |
| T1 | @implement | Test-first: reescribir casos (2)-(3) del harness (rojo contra código actual) | `scripts/test-busqueda-fixtures.ts` | ~10 |
| T2 | @implement | Modelo: `buscarCanciones` → `[]` con query vacía + comentarios | `src/lib/busqueda.ts` | ~6 |
| T3 | @implement | UI: acotar mensaje «Aún no hay canciones en el catálogo.» | `src/components/CancionSearch.tsx` | ~4 |
| T4 | @test | Suite completa (`test-busqueda.ts`, resto de harnesses) + verificación UI en :3000 + lint/build | — | — |
| T5 | @reviewer | Compuerta final; docs post-merge (D5) | — | — |

## Riesgos y backlog no bloqueante

- Riesgo baixo: cambio de semántica documentado (FEAT-010 D5) revocado por el usuario; specs antiguas quedan como historia.
- Backlog: valorar la misma semántica «blanco → sin resultados» para el historial de versículos (`HistoryPanel`) si el usuario lo pide (no hacer sin petición explícita).
