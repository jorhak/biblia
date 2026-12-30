---
title: Registro de Componentes Frontend (Next.js)
tags: [frontend, nextjs, componentes, reutilizacion]
---

# Registro de Componentes Reutilizables

Consulta este catálogo **antes** de crear cualquier componente nuevo en `frontend/src/components/`. Si ya existe un componente equivalente, reutilízalo o extiéndelo; si creas uno nuevo reutilizable, regístralo aquí en el mismo PR.

| Componente | Ruta | Props principales | Uso / Variantes | Estado |
| :--- | :--- | :--- | :--- | :--- |
| `VerseForm` | `frontend/src/components/VerseForm.tsx` | `onBuscar(libro, capitulo, versiculo)`, `cargando` | Formulario de búsqueda por libro/capítulo/versículo (FEAT-006). Cliente. | Activo |
| `HistoryPanel` | `frontend/src/components/HistoryPanel.tsx` | `items: Versiculo[]`, `onSelect(v)`, `actual?` | Panel de historial (columna izquierda, máx 20). Cliente. | Activo |
| `VerseDisplay` | `frontend/src/components/VerseDisplay.tsx` | `versiculo`, `error`, `cargando` | Visualización del versículo actual / mensaje de error. Cliente. | Activo |

## Hooks de lógica cliente (no presentacionales)

| Hook | Ruta | Responsabilidad |
| :--- | :--- | :--- |
| `useVersiculo` | `frontend/src/lib/useVersiculo.ts` | Estado del visor: búsqueda, navegación ↑/↓ con salto de capítulo, historial (`localStorage`). FEAT-008: sincronización en vivo ventana↔ventana (`CANAL_PROYECTOR`, `publicarProyector`, `ACTUAL_KEY`, `mismaClave`, tipo `MensajeProyector`). |
| `useProyector` | `frontend/src/lib/useProyector.ts` | Controlador del lienzo `/proyector` (FEAT-008): versículo mostrado, toggle de cursor (doble clic), sync en vivo por `BroadcastChannel` + respaldo `storage`, Escape cierra con opener, ↑/↓ publican `{tipo:"navegar"}`. |
| API cliente | `frontend/src/lib/api.ts` | `fetchVersiculo`, `fetchCapitulo` contra la API Go (`NEXT_PUBLIC_API_URL`). |
