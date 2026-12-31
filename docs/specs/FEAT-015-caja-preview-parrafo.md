---
title: "FEAT-015 — Caja de vista previa del párrafo a proyectar en /canciones"
feature: FEAT-015
run: SF-20261231-005
branch: feature/FEAT-015-caja-preview-parrafo
date: 2026-12-31
estado: aprobada
tags: [spec, frontend, nextjs, mvc, cancionero, proyeccion, a11y, owasp]
---

# FEAT-015 — Caja de vista previa del párrafo a proyectar en /canciones

## Contexto

Requerimiento del usuario: en `/canciones` debe existir una **caja de vista previa** que muestre el párrafo que se va a proyectar en la segunda pantalla, igual que `/` muestra el versículo actual mediante `VerseDisplay`.

Estado verificado en código (rama `feature/FEAT-015-caja-preview-parrafo`, commit base `a78732d`):

- `frontend/src/lib/useCanciones.ts:29-30` — estado `actual`/`indice`; `:39-46` hidrata desde `restaurarActual` (`frontend/src/lib/cancionEstado.ts:94-115`, índice clampado); `:83-96` `seleccionar` persiste+emite; `:100-111` `navegar`; `:121` `escucharNavegacionCancion` (navegación originada en la ventana proyector llega al hook); `:158` expone `parrafos`.
- `frontend/src/lib/cancionCanal.ts:21-27` `emitirCancion` persiste `CANCION_ACTUAL_KEY`+`MODO` y difunde; `:45-55` `escucharNavegacionCancion`.
- `frontend/src/lib/canciones.ts:9-23` `dividirParrafos` (FEAT-013): cada línea no vacía es un párrafo de proyección.
- `frontend/src/app/canciones/page.tsx:20-21` desestructura el hook; `:78-86` línea de estado `aria-live` («Actual: {titulo} — párrafo {indice+1} de {parrafos.length}») = ancla de ubicación.
- `frontend/src/components/VerseDisplay.tsx` (32 líneas) = precedente FEAT-006; sus props `{versiculo, error, cargando}` son específicas de versículo.
- `frontend/scripts/test-limpiar-e2e.ts:96-98` — tras «Limpiar panel» el `body.innerText` **no** debe contener «Actual:».
- `frontend/src/components/REGISTRY.md` — registro obligatorio de componentes reutilizables.

## Objetivo y alcance

**Dentro**: componente nuevo `PreviewParrafo.tsx` + integración en `/canciones` + registro en REGISTRY.md + pruebas (unit/e2e).

**Fuera de alcance**: tocar archivos legacy raíz (`index.html`, `proyector.html`, `datos.js`); dependencias npm; `npm run build`; migraciones backend; cambios en `/proyector` (FEAT-014 ya cerrado); edición de párrafos desde la caja.

## Contratos MVC

- **Modelo (datos/lógica)**: sin cambios. Fuente única de verdad = `useCanciones` (`actual`, `indice`, `parrafos`). La caja es función pura de props (props reales entregadas, review 2026-12-31): `{ parrafos: string[]; indice: number; hayCancion: boolean }`. `hayCancion` distingue el hint D4(a) (sin canción) del D4(b) (canción sin párrafos que proyectar); `titulo` no se usó porque el título ya se muestra fuera de la caja.
- **Controlador**: sin cambios en Go; en frontend el «controlador» ya es `useCanciones` — no se crea estado nuevo ni hook nuevo.
- **Vista**: nuevo `frontend/src/components/PreviewParrafo.tsx` (presentacional, sin estado propio); se monta en el `<section>` central de `frontend/src/app/canciones/page.tsx` bajo la línea de estado `:78-86`.

## Decisiones

- **D1 — Fuente del preview**: `parrafos[indice]` del mismo `useCanciones` de la página. Garantiza sincronía siempre, incluida la navegación originada en la ventana proyector (llega vía `escucharNavegacionCancion` → `navegar`, `useCanciones.ts:121`); `/proyector` nunca escribe estado de canción, solo eco de navegación. No se añade estado nuevo.
- **D2 — Componente nuevo, no reutilizar `VerseDisplay`**: sus props son de dominio versículo (`versiculo/error/cargando`); reutilizarlo mezclaría dominios. Se registra en `REGISTRY.md` en el mismo PR (skill `frontend-component-reuse`).
- **D3 — Ubicación**: `<section>` central de `/canciones/page.tsx`, inmediatamente bajo la línea de estado existente (`:78-86`), antes del formulario. Ancho ya acotado por `maxWidth: 720`.
- **D4 — Estados**: (a) sin canción (`actual` null) → hint gris «Selecciona una canción para previsualizar el párrafo a proyectar»; (b) canción con `parrafos.length === 0` → hint «Esta canción no tiene párrafos que proyectar»; (c) contenido → `<article aria-live="polite">` con el párrafo y contador «Párrafo {indice+1} de {parrafos.length}».
- **D5 — Compatibilidad con harness**: la caja **no** debe dejar el literal «Actual:» en el body tras «Limpiar panel» (`test-limpiar-e2e.ts:96-98`); el hint del estado (a) no usa ese literal.
- **D6 — Seguridad/a11y**: sin dependencias nuevas; XSS prevented solo por escaping de React (prohibido `dangerouslySetInnerHTML`); `aria-live="polite"` en el contenido.
- **D7 — Límites PR**: diff ≤400 líneas totales; ≤150 por archivo; ≤300 por archivo fuente; ≤50 por función. Archivos tocados: `PreviewParrafo.tsx` (nuevo, ~60), `page.tsx` (+~8), `REGISTRY.md` (+2), pruebas. Verificar con `python3 .software-factory/pr_check.py`.
- **D8 — Hardening AC5 (hallazgo @test test-first, decisión del orquestador 2026-12-31)**: `restaurarActual` (`cancionEstado.ts:107`) pasa de `typeof resuelta.indice === "number"` a `Number.isFinite(resuelta.indice)`: `NaN` satisface la guarda `typeof` y `Math.min(Math.max(NaN,0),total−1)` propagaría NaN a la UI («Párrafo NaN de N»). Inalcanzable por la ruta real (JSON.parse de localStorage nunca produce NaN), pero es un endurecimiento de 1 línea, cubierto con caso de prueba en `test-preview-parrafo.ts`. Comportamiento idéntico para índices válidos.

## Criterios de aceptación

- **AC1**: Dado una canción seleccionada en `/canciones`, cuando se muestra la página, entonces la caja muestra `parrafos[indice]` del hook y el contador «Párrafo N de M».
- **AC2**: Dada navegación desde la ventana proyector (o teclado), cuando cambia el índice, entonces la caja se actualiza sin recarga (mismo estado del hook).
- **AC3 (borde)**: Dado que no hay canción (`actual` null), entonces se muestra el hint (a) de D4 y NO el literal «Actual:» en el body (D5).
- **AC4 (borde/error)**: Dado una canción con letra vacía o solo líneas en blanco (`parrafos.length === 0`), entonces se muestra el hint (b) y no hay crash ni índice inválido.
- **AC5 (borde)**: Dado hidratación con índice persiste mayor que `parrafos.length`, entonces el índice se clampa (ya resuelto en `restaurarActual`, `cancionEstado.ts:94-115`) y la caja muestra un párrafo válido.
- **AC6 (seguridad/OWASP A03)**: Dada letra con `<script>alert(1)</script>`, entonces se renderiza como texto escapado; sin `dangerouslySetInnerHTML`.
- **AC7 (a11y)**: La región de contenido tiene `aria-live="polite"`; lectores de pantalla anuncian cambios de párrafo sin foco.

## Plan de tareas atómicas

1. **@test** — Extender `frontend/scripts/test-canciones.ts` (141 líneas → ≤150) o crear harness mínimo con pruebas de lógica pura de render (estados D4 a/c) y caso XSS AC6. Archivos: `frontend/scripts/*`.
2. **@implement** — Crear `frontend/src/components/PreviewParrafo.tsx` (~60 líneas, función ≤50). Archivos: nuevo.
3. **@implement** — Integrar en `frontend/src/app/canciones/page.tsx` (≤+15 líneas) bajo la línea de estado `:78-86`. Archivos: `page.tsx`.
4. **@implement** — Registrar en `frontend/src/components/REGISTRY.md`. Archivos: `REGISTRY.md`.
5. **@test** — Ejecutar `test-canciones.ts`, `test-limpiar-e2e.ts` y auditorías en paralelo (skill `parallel-quality-audits`); reportar fallos reproducibles.
6. **@reviewer** — Compuerta final: spec, OWASP, límites PR (`pr_check.py`), docs post-merge (`docs-update-after-merge`: `manual-usuario.md` §5, `arquitectura.md`).

## Riesgos

- **R1**: Conflicto con el harness «Limpiar panel» si el hint introduce «Actual:» → mitigado por D5; @test lo verifica (AC3).
- **R2**: Crecimiento de `page.tsx` más allá de 150 líneas de diff → la integración se mantiene en +15 líneas; el componente vive en `components/`.
- **R3**: Sin migraciones backend; si se pidiera editar párrafos desde la preview, sería cambio estructural fuera de alcance (nueva feature).
