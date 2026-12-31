---
title: Registro de Componentes Frontend (Next.js)
tags: [frontend, nextjs, componentes, reutilizacion]
---

# Registro de Componentes Reutilizables

Consulta este catálogo **antes** de crear cualquier componente nuevo en `frontend/src/components/`. Si ya existe un componente equivalente, reutilízalo o extiéndelo; si creas uno nuevo reutilizable, regístralo aquí en el mismo PR.

| Componente | Ruta | Props principales | Uso / Variantes | Estado |
| :--- | :--- | :--- | :--- | :--- |
| `VerseForm` | `frontend/src/components/VerseForm.tsx` | `onBuscar(libro, capitulo, versiculo)`, `cargando` | Formulario de búsqueda por libro/capítulo/versículo (FEAT-006). Cliente. | Activo |
| `HistoryPanel` | `frontend/src/components/HistoryPanel.tsx` | `items: Versiculo[]`, `onSelect(v)`, `actual?`, `onLimpiar?` | Panel de historial (columna izquierda, máx 20). FEAT-009: botón «Eliminar historial» cuando `onLimpiar` está definido y hay entradas. Cliente. | Activo |
| `VerseDisplay` | `frontend/src/components/VerseDisplay.tsx` | `versiculo`, `error`, `cargando` | Visualización del versículo actual / mensaje de error. Cliente. | Activo |
| `Navbar` | `frontend/src/components/Navbar.tsx` | sin props (usa `usePathname`) | Navegación entre secciones Biblia (`/`) y Canciones (`/canciones`). FEAT-010: se renderiza dentro de ambas páginas, NO en el layout raíz (AC11). Cliente. | Activo |
| `CancionSearch` | `frontend/src/components/CancionSearch.tsx` | `catalogo: Cancion[]`, `onSelect(c)`, `cargando?`, `error?` | Búsqueda difusa FEAT-010 (título/cantante/género; acentos, mayúsculas, substrings, typos ligeros) con aviso «¿querías decir…?» vía `sugerirTitulo` (AC6); FEAT-017: input en blanco (vacío/solo espacios) → sin resultados (ni lista ni contador). Cliente. | Activo |
| `ProyectarPanel` | `frontend/src/components/ProyectarPanel.tsx` | `items: Cancion[]`, `onSelect(c)`, `actual?`, `onLimpiar?` | Panel izquierdo «a proyectar» FEAT-010 (máx 20; TTL 6 h y purga los gestiona `useCanciones`; botón limpiar con `window.confirm`). Cliente. | Activo |
| `CancionForm` | `frontend/src/components/CancionForm.tsx` | `onGuardar(nueva: NuevaCancion)` | Formulario de alta FEAT-011 (columna derecha de `/canciones`: título/cantante/género/año/letra → `useCanciones.crear` → `POST /canciones`; el servidor es autoritativo). Cliente. | Activo |
| `PreviewParrafo` | `frontend/src/components/PreviewParrafo.tsx` | `parrafos: string[]`, `indice: number`, `hayCancion: boolean` | Caja de vista previa del párrafo a proyectar en `/canciones` (FEAT-015): función pura de props, sin estado propio; fuente única de verdad `useCanciones`. Estados D4: sin canción → hint gris; `parrafos.length===0` → hint; contenido → `<article aria-live="polite">` + contador «Párrafo N de M» (índice acotado en vista, AC5). Cliente. | Activo |

## Hooks de lógica cliente (no presentacionales)

| Hook | Ruta | Responsabilidad |
| :--- | :--- | :--- |
| `useVersiculo` | `frontend/src/lib/useVersiculo.ts` | Estado del visor: búsqueda, navegación ↑/↓ con salto de capítulo, historial (`localStorage`). FEAT-008: sincronización en vivo ventana↔ventana (`CANAL_PROYECTOR`, `publicarProyector`, `ACTUAL_KEY`, `mismaClave`, tipo `MensajeProyector`). |
| `useProyector` | `frontend/src/lib/useProyector.ts` | Controlador del lienzo `/proyector` (FEAT-008): versículo mostrado, toggle de cursor (doble clic), sync en vivo por `BroadcastChannel` + respaldo `storage`, Escape cierra con opener, ↑/↓ publican `{tipo:"navegar"}`. |
| API cliente | `frontend/src/lib/api.ts` | `fetchVersiculo`, `fetchCapitulo` contra la API Go (`NEXT_PUBLIC_API_URL`). |
| Lógica del historial | `frontend/src/lib/historial.ts` | FEAT-009: módulo puro (sin DOM) del historial con TTL de 6 h: `normalizarHistorial` (migra formato antiguo, purga expiradas, ordena, corta a `HIST_MAX=20`), `entradasADedup`, `purgarExpiradas`, `mismaClave`, `HIST_TTL_MS`. Test: `frontend/scripts/test-historial.ts` (`node scripts/test-historial.ts`). |
