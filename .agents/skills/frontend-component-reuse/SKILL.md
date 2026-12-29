---
name: frontend-component-reuse
description: >-
  Garantiza la reutilización y registro de componentes UI en Next.js (frontend/src/components/REGISTRY.md).
  Úsala antes de diseñar o implementar cualquier vista o componente en frontend.
---

# Reutilización y Registro de Componentes Frontend

## Regla Principal
Nunca crees desde cero un componente UI que ya exista en `frontend/src/components/`.

## Flujo Obligatorio
1. **Consultar**: Lee `frontend/src/components/REGISTRY.md` y revisa `frontend/src/components/` antes de proponer o escribir código UI.
2. **Reutilizar o Extender**: Si existe un componente similar, reutilízalo o agrega props/variantes limpias manteniendo retrocompatibilidad.
3. **Registrar**: Si creas un componente reutilizable nuevo, agrégalo a la tabla de `frontend/src/components/REGISTRY.md` en el mismo commit/PR indicando nombre, ruta, props principales y uso.
4. **Auditar**: `@test` (UI / Patrones de Diseño) y `@reviewer` deben rechazar (`FAIL` / `CHANGES_REQUESTED`) cualquier PR con componentes duplicados o no registrados.
