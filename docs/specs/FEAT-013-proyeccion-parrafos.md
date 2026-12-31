---
title: "FEAT-013 — Proyección por párrafo: bloques separados por línea en blanco"
feature: FEAT-013
run: SF-20261231-003
branch: feature/FEAT-013-proyeccion-parrafos
date: 2026-12-31
estado: propuesta
tags: [spec, frontend, nextjs, mvc, proyeccion, cancionero, retrocompatible, owasp]
---

# FEAT-013 — Proyección por párrafo: bloques separados por línea en blanco

## Contexto

Requerimiento del usuario: **«las canciones se deben proyectar por párrafo no por línea»**.

Estado actual verificado en código:

- `frontend/src/lib/canciones.ts:8-13` — `dividirParrafos(letra)` hace `split(/\r?\n/)` + `trim` + descarte de vacías: **cada línea es una unidad de proyección independiente**. El JSDoc (`:6-7`) y la cabecera (`:1-3`) citan «spec D6 / AC7» de FEAT-010.
- FEAT-010 codificó esa semántica: `docs/specs/FEAT-010-canciones.md:63` (D6: «split `/\r?\n/`, trim, descarta vacíos») y `:81` (AC7). El placeholder del formulario `frontend/src/components/CancionForm.tsx:126` («Cada salto de línea define un párrafo») la comunica al usuario.
- Consumidores de la semántica (todos derivan de `dividirParrafos`, cambio 100 % transparente salvo la propia función):
  - `frontend/src/lib/cancionEstado.ts:56-63` — `resolverCancion` divide la letra (`:60`).
  - `frontend/src/lib/useCanciones.ts:103` — total navegable con ↑/↓; `:158` — `parrafos` derivado.
  - `frontend/scripts/test-canciones.ts:59-71` — casos 10-11 codifican la semántica por línea.
- Render: `frontend/src/app/proyector/page.tsx:49-51` — `<p>{cancion.parrafos[cancion.indice]}</p>` **sin** `whiteSpace`; los `\n` internos de un string se colapsan en HTML (un párrafo multi-línea se vería como una sola línea fluida).
- Round-trip: `frontend/src/lib/cancionEstado.ts:91-92` (comentario) y `:107` — `restaurarActual` reconstruye `letra` con `parrafos.join("\n")`.
- Protocolo: `frontend/src/lib/useVersiculo.ts:35-40` (`CancionProyector {id,titulo,parrafos:string[],indice}`) y `:47-52` (`MensajeProyector`) — **no se toca** (retrocompatibilidad, AC9).
- Backend: `letra` es texto plano multi-línea (`backend/initdb/03_canciones.sql`; validación de sólo longitud en `backend/controllers/cancion_controller_create.go:14-25`). FEAT-010 D6 lo diseñó así a propósito: «el contrato REST no cambia si mañana cambia la semántica de párrafo» (`docs/specs/FEAT-010-canciones.md:63`). **Cero cambios de backend.**

## Objetivo y alcance

**Objetivo**: que una «canción proyectable» sea un **párrafo** = bloque maximal de líneas consecutivas no vacías, separadas de otros párrafos por ≥1 línea en blanco; la proyección muestra un párrafo por paso de ↑/↓, preservando los saltos de línea internos del autor.

**Dentro del alcance**:

1. Nueva semántica de `dividirParrafos` (`frontend/src/lib/canciones.ts`).
2. Round-trip fiel de `restaurarActual` con separador `"\n\n"` (`frontend/src/lib/cancionEstado.ts:107` + comentario `:91-92`).
3. Preservación de saltos internos al proyectar: `whiteSpace: "pre-line"` en `frontend/src/app/proyector/page.tsx:49`.
4. Tests: casos 10-11 actualizados + casos nuevos de bordes (`frontend/scripts/test-canciones.ts`).
5. Copy de UI: placeholder de `CancionForm.tsx:126`.
6. Docs post-merge (skill `docs-update-after-merge`): `docs/arquitectura.md:61`, `docs/manual-usuario.md`, celda `docs/diagramas/feat-010-canciones.drawio:52` («letra (párrafos \n)»).

**Fuera del alcance**:

- Backend Go, esquema SQL y contrato REST: **cero cambios** (verificado: `backend/controllers/cancion_controller.go:29-33`, `backend/controllers/cancion_controller_create.go`, `backend/models/cancion.go`, `backend/initdb/03_canciones.sql`).
- Protocolo BroadcastChannel (`MensajeProyector`, `useVersiculo.ts:47-52`) y keys localStorage (`:21`, `:27`, `:30`): intactos.
- Migración de datos: BD viva vacía (COUNT=0 tras TRUNCATE de FEAT-012); localStorage antiguo degrada con elegancia (D4).
- Archivos legacy de la raíz (`index.html`, `proyector.html`, `datos.js`): **prohibido tocarlos**.
- Refactors no solicitados (p. ej. reescribir `useCanciones.ts` o `useProyector.ts`: no requieren cambio, derivan todo de `dividirParrafos`).

## Decisiones

- **D1 — Definición de párrafo.** Un párrafo es un bloque maximal de líneas consecutivas no vacías, separado de otros párrafos por ≥1 línea en blanco. Una línea compuesta sólo por espacios/tabs cuenta como en blanco. Se normaliza `\r\n` → `\n` antes de dividir (el split actual ya usa `/\r?\n/`, `canciones.ts:10`). Cada línea del párrafo se `trim` (consistente con FEAT-010 y determinista frente a `pre-line`). Esta definición coincide con la convención estándar de letras (verso/estribillo separados por línea en blanco) y con lo que el usuario pide («por párrafo no por línea»).
- **D2 — Representación: párrafo = UN string con sus `\n` internos preservados.** `parrafos: string[]` no cambia de tipo → protocolo y consumers intactos. Render con `whiteSpace: "pre-line"` en `proyector/page.tsx:49`: los `\n` internos se ven como saltos de línea, las secuencias de espacios colapsan. **Alternativa evaluada y rechazada**: colapsar el párrafo a bloque fluido (reemplazar `\n` internos por espacio al renderizar) — descartada porque destruye la estructura de líneas que el autor escribió (estrofas con líneas repetidas, alineación de estribillos) y la proyección debe ser fiel a la letra; `pre-line` es la opción fiel y no toca datos.
- **D3 — Round-trip fiel.** `restaurarActual` reconstruye `letra` con `parrafos.join("\n\n")` (hoy `join("\n")` en `cancionEstado.ts:107`). Propiedad verificable: `dividirParrafos(parrafos.join("\n\n"))` **deep-equals** `parrafos`, porque cada elemento ya viene trimmeado y sin líneas en blanco internas (D1). Se actualiza el comentario `:91-92`. Degradación heredada: un array antiguo (una línea por elemento, formato FEAT-010/011) unido con `"\n\n"` produce N párrafos — exactamente el comportamiento anterior, sin pérdida ni excepción (ver D4).
- **D4 — Sin migración de datos.** BD viva vacía (FEAT-012 TRUNCATE) y `letra` ya es texto plano multi-línea: no hay nada que migrar. Un `localStorage` con forma antigua (una línea por elemento) degrada con elegancia: se proyecta línea a línea como antes; la próxima emisión reescribe la forma nueva. Se documenta en manual-usuario (T7), no se escribe código de migración.
- **D5 — Tests (test-first).** Casos borde obligatorios en `frontend/scripts/test-canciones.ts` (runner: `node scripts/test-canciones.ts` desde `frontend/`, node v26 type stripping, sólo `node:assert`): `""`→`[]`; sólo blancos (`"\n\n  \n\t\n"`)→`[]`; CRLF; separador con espacios/tabs; blancos iniciales/finales; párrafo multi-línea→1 elemento con `\n`; dos párrafos→2 elementos; propiedad round-trip (AC7); degradación de forma antigua (AC8). Los casos 10-11 actuales (`:59-71`) codifican la semántica vieja y se reescriben.
- **D6 — Documentación post-merge.** Sin cambio estructural (no hay componentes nuevos): sólo actualización de etiquetas/copy — `docs/arquitectura.md:61` (fila `dividirParrafos`), `docs/manual-usuario.md` (sección Canciones: cómo separar párrafos), celda `d1` de `docs/diagramas/feat-010-canciones.drawio:52` («letra (párrafos \n)» → «letra (bloques separados por línea en blanco)»). Se hace en la compuerta `docs-update-after-merge` tras el merge a develop/qa. Las specs FEAT-010 (`:63`, `:81`) quedan como historia inmutable; esta spec las **reemplaza** en lo relativo a la semántica de división.
- **D7 — Copy de UI.** Placeholder de `CancionForm.tsx:126` pasa de «Cada salto de línea define un párrafo» a describir el separador por línea en blanco (p. ej. «Separa párrafos con una línea en blanco»). El copy de `frontend/src/app/canciones/page.tsx:70` («↑/↓ navegan por párrafo de la letra») deja de ser aspiracional y pasa a ser literalmente cierto: no se modifica.

## Criterios de aceptación

Todos verificables vía `node scripts/test-canciones.ts` (desde `frontend/`), `npm run build`, inspección de diff y `python3 .software-factory/pr_check.py`.

- **AC1 — Semántica por párrafo**: `dividirParrafos("verso a\nverso b\n\nestribillo")` → `["verso a\nverso b", "estribillo"]` (2 elementos, no 3).
- **AC2 — Vacíos defensivos**: `""` → `[]`; `"\n\n  \n\t\n"` → `[]`.
- **AC3 — CRLF**: `"a\r\nb\nc\r\n\nd"` → `["a\nb\nc", "d"]`.
- **AC4 — Separadores con espacios**: `"uno\n   \ndos"` → `["uno", "dos"]` (línea sólo-espacios = en blanco).
- **AC5 — Blancos en bordes**: `"\n\nuno\n\ndos\n\n"` → `["uno", "dos"]`.
- **AC6 — Párrafo multi-línea**: 3 líneas sin blancos entre ellas → 1 elemento con 2 `\n` internos.
- **AC7 — Round-trip fiel**: para cada fixture, `dividirParrafos(parrafos.join("\n\n"))` deep-equals `parrafos`; y `restaurarActual` (con `CANCION_ACTUAL_KEY` en forma nueva) produce una `letra` que se re-divide en los mismos párrafos.
- **AC8 — Degradación de forma antigua**: un `parrafos` estilo FEAT-010 (una línea por elemento) unido con `"\n\n"` produce N párrafos sin excepción (propiamente, el mismo conteo que hoy).
- **AC9 — Protocolo intacto**: `git diff` no muestra cambios en `frontend/src/lib/useVersiculo.ts` ni en `frontend/src/lib/cancionCanal.ts`; tipos `CancionProyector`/`MensajeProyector` idénticos (retrocompatibilidad garantizada por diseño FEAT-010, `useVersiculo.ts:42-46`).
- **AC10 — Render fiel**: `/proyector` muestra el párrafo actual preservando sus saltos internos (`whiteSpace: "pre-line"` en `proyector/page.tsx:49`); verificación visual con letra de 2 estrofas separadas por línea en blanco.
- **AC11 — Navegación por párrafo**: ↑/↓ mueve **un párrafo** por paso; el contador `indice+1/total` (`proyector/page.tsx:47`) cuenta párrafos (deriva de `useCanciones.ts:103`, transparente).
- **AC12 — Copy correcto**: placeholder de `CancionForm.tsx:126` describe el separador por línea en blanco; `canciones/page.tsx:70` sigue siendo veraz.
- **AC13 — No regresión**: casos 1-9 de `test-canciones.ts` siguen en verde; `npm run lint` y `npm run build` limpios; `cd backend && go vet ./... && go test ./...` sin cambios (no se toca Go).
- **AC14 — Seguridad y tamaño de PR (OWASP)**: sin nueva superficie de ataque — la letra se renderiza sólo como nodo de texto React (escapado automático; sin `dangerouslySetInnerHTML`, OWASP A03 Injection mitigado por diseño); sin nuevas dependencias (A06); sin cambios de control de acceso (A01/A02). Diff ≤400 líneas, ≤150 por archivo, ≤50 por función; `pr_check.py` en verde.

## Tareas atómicas

Orden del pipeline: T1 (test-first, rojo) → T2-T5 (implement) → T6 (verify) → T7 (docs post-merge). Estimación total del diff: ~90 líneas (muy por debajo del límite de 400).

| # | Subagente | Tarea | Archivos objetivo | Done criteria |
|---|-----------|-------|-------------------|---------------|
| T1 | @test | Test-first: reescribir casos 10-11 (`:59-71`) con la semántica de párrafos y añadir casos AC1-AC8 (incluida propiedad round-trip y degradación de forma antigua) | `frontend/scripts/test-canciones.ts` (~+35) | `node scripts/test-canciones.ts` FALLA (rojo) exactamente en los casos nuevos; casos 1-9 en verde |
| T2 | @implement | Nueva semántica de `dividirParrafos`: agrupar bloques de líneas no vacías unidas por `\n`; actualizar JSDoc `:6-7` y cabecera `:1-3` | `frontend/src/lib/canciones.ts:8-13` (~15) | AC1-AC6 en verde; función ≤50 líneas; archivo ≤300 líneas |
| T3 | @implement | `restaurarActual`: `join("\n\n")` + comentario round-trip | `frontend/src/lib/cancionEstado.ts:91-92,107` (~4) | AC7 en verde |
| T4 | @implement | Render del párrafo con `whiteSpace: "pre-line"` | `frontend/src/app/proyector/page.tsx:49` (~1) | AC10 verificado visualmente; `npm run build` limpio |
| T5 | @implement | Placeholder del formulario: describir separador por línea en blanco | `frontend/src/components/CancionForm.tsx:126` (~1) | AC12 |
| T6 | @test | Verificación completa: `node scripts/test-canciones.ts` (verde), `npm run lint`, `npm run build`, `cd backend && go vet ./... && go test ./...`, `python3 .software-factory/pr_check.py`; auditorías en paralelo (skill `parallel-quality-audits`) | — (solo verificación) | Todos los checks en verde; resultado real de pruebas registrado en trazabilidad |
| T7 | @implement (post-merge) | Compuerta `docs-update-after-merge`: actualizar `docs/arquitectura.md:61`, `docs/manual-usuario.md` (sección Canciones), celda `d1` de `docs/diagramas/feat-010-canciones.drawio:52` | docs | Docs reflejan la semántica por párrafo tras merge a develop/qa |

## Riesgos

- **R1 — Hábito del usuario**: quien escribía letras expecting proyección línea-a-línea ahora obtiene párrafos. Mitigación: placeholder (T5) + manual-usuario (T7). Es exactamente lo pedido.
- **R2 — localStorage antiguo** (forma FEAT-010/011, una línea por elemento): degrada a proyección línea-a-línea sin excepción (D3/D4, AC8); la primera emisión reescribe la forma nueva. Documentado, sin código de migración.
- **R3 — Ventanas mixtas durante rollout** (pestaña /proyector vieja + emisor nueva): la pestaña vieja colapsa los `\n` internos (bloque fluido) — degradación visual aceptable, sin crash; el protocolo es compatible por tipo discriminado (`useVersiculo.ts:42-46`).
- **R4 — `pre-line` y espacios internos**: cada línea se trimea en `dividirParrafos` (D1), determinista; `pre-line` colapsa secuencias de espacios, evitando artefactos visuales. Cubierto por AC4/AC6.
- **R5 — Tamaño de PR**: estimado ~90 líneas de diff; `pr_check.py` (T6) lo confirma antes de abrir el PR.
