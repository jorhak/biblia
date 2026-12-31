---
title: FEAT-011 — Alta de canciones (formulario en /canciones)
feature: FEAT-011
run: SF-20261231-001
branch: feature/FEAT-011-alta-cancion
date: 2026-12-31
---

# FEAT-011 — Alta de canciones: formulario en la parte derecha de `/canciones`

## Alcance

La página `/canciones` pasa a un layout de tres columnas: panel izquierdo «a proyectar» (existente), centro de búsqueda/listado (existente) y **formulario de alta a la derecha** con inputs (título, cantante, género, año, letra) y botón **Guardar** que ejecuta `POST /canciones` vía `api.postCancion` (ya existe desde FEAT-010).

## Criterios de aceptación

- **AC1**: El formulario se renderiza en la parte derecha de `/canciones` (columna propia, visible sin scroll horizontal; el layout existente de panel izquierdo y centro no se rompe).
- **AC2**: Inputs: **título** (requerido), **cantante** (opcional), **género** (select cerrado: cumbia, pop, himno, alabanzas, adoracion, otros), **año** (opcional, numérico), **letra** (requerida, textarea por párrafos con saltos de línea). Botón «Guardar» tipo submit.
- **AC3**: MVC: el envío pasa por el controlador cliente (`useCanciones.crear`) → `api.postCancion`. El componente no llama a `fetch` directamente.
- **AC4**: Éxito (201): el formulario se resetea, se muestra mensaje de confirmación y el **catálogo se refresca** para que la canción nueva sea buscable/seleccionable de inmediato.
- **AC5**: Error (400/413): se muestra el mensaje del servidor (role="alert"); el servidor sigue siendo autoritativo (AC12 FEAT-010). La validación cliente es mínima (HTML5 required/maxlength), sin duplicar lógica de servidor.
- **AC6**: Sin regresión Biblia (patrón AC10): flujos `/` y `/proyector` intactos; no se toca `useVersiculo`, `biblia:historial`, ni los legados `index.html`/`proyector.html`/`datos.js` de la raíz.
- **AC7**: `CancionForm` se registra en `frontend/src/components/REGISTRY.md` (skill frontend-component-reuse).
- **AC8**: Pruebas: contrato/E2E cubre alta exitosa (201 → catálogo crece) y error de validación visible; la suite existente (go test, tsc, lint, E2E limpiar) sigue verde.
- **AC9**: `pr_check.py --base develop` PASS antes de integrar.

## Decisiones

- **D1**: Nuevo componente cliente `frontend/src/components/CancionForm.tsx` (estado local de los campos; props `onGuardar(nueva: NuevaCancion)` y `guardando`/`error` según convención VerseForm).
- **D2**: Lista de géneros como constante pura exportada desde `frontend/src/lib/cancionEstado.ts` (módulo de lógica ya existente) → testeable sin DOM.
- **D3**: Refresco del catálogo tras el alta con `cargarCatalogo()` (recarga completa; coherente con D5 de FEAT-010 y mantiene `total` exacto). Alternativa append descartada por inconsistencia de paginación.
- **D4**: Layout: columna derecha `aside` con ancho fijo ~320px (similar al panel izquierdo de 260px), apilada verticalmente; en anchuras estrechas el flex ya envuelve (`flexWrap` no aplica a main; se usa minWidth en el aside y el centro conserva maxWidth 720).
- **D5**: Año: input type="number" min={1000} max={añoActual+1} (coincide con el rango del servidor); cantante/título con maxLength 200; letra maxLength 20000 como pista, servidor autoritativo.
- **D6** (decisión usuario 2026-12-31): el defecto D-SD-1 (duplicados de `titulo` sin UNIQUE en BD) se **difiere a FEAT-012** con migración formal y deduplicación controlada. FEAT-011 se cierra solo con la guarda cliente de doble submit (`CancionForm.tsx:41` + botón `disabled={guardando}`), verificada en runtime (doble clic rápido → delta=1 en BD).

## Tareas atómicas

- **T1**: `lib/cancionEstado.ts` (+ constante `GENEROS_CANCION`) y componente `components/CancionForm.tsx` (AC2/AC5/D1/D2/D5).
- **T2**: `lib/useCanciones.ts` (+ `crear`) y `app/canciones/page.tsx` (layout 3 columnas + cableado; AC1/AC3/AC4).
- **T3**: REGISTRY.md, prueba de contrato/E2E del alta, verificación completa (go test, tsc, lint, E2E) y docs post-merge (AC7/AC8).