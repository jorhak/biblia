---
name: code-review-gate
description: >-
  Lista de verificación para la compuerta de revisión final (@reviewer): cumplimiento de spec, calidad, seguridad y pruebas.
  Úsala antes de aprobar cualquier entrega en el pipeline Software Factory.
---

# Compuerta de Revisión (*Code Review Gate*)

## Checklist de Auditoría

1. **Cumplimiento de Especificación**:
   - ¿Se cumplen todos los criterios de aceptación?
   - ¿Hay cambios fuera de alcance no justificados?
2. **Correctitud y Casos Borde**:
   - ¿Se manejan entradas inválidas, vacías o errores de forma explícita?
   - ¿Existen posibles regresiones en módulos vecinos?
3. **Calidad, Mantenibilidad, Reutilización y Estándar de Líneas**:
   - ¿Hay código duplicado, funciones > **50 líneas**, archivos fuente > **300 líneas** o nombres ambiguos?
   - En frontend: ¿se reutilizaron los componentes de `frontend/src/components/REGISTRY.md` y se registraron los nuevos?
   - Para PR hacia `main`: ¿pasa `python3 .software-factory/pr_check.py` (<= **400 líneas** totales y <= **150 líneas** de diff por archivo)? Si excede, rechazar (`CHANGES_REQUESTED`) y pedir división/refactor.
4. **Seguridad (OWASP Top 10) y Arquitectura (MVC)**:
   - ¿Se validó contra el **OWASP Top 10** (inyecciones, control de acceso, secretos, configuración, SSRF)?
   - ¿Se respeta la separación **MVC** (Modelo-Vista-Controlador)?
5. **Evidencia de Pruebas y Auditorías Paralelas**:
   - ¿Se ejecutaron las pruebas después de la última edición?
   - ¿Están verificadas las 6 dimensiones paralelas (Seguridad OWASP Top 10, UX, UI, Arquitectura MVC, System Design, Patrones de Diseño)?

## Veredicto
- `APPROVE`: Todos los criterios, pruebas y auditorías paralelas pasan. Se cierra el ciclo.
- `CHANGES_REQUESTED`: Lista de hallazgos clasificados (`[CRÍTICO]`, `[MAYOR]`, `[MENOR]`) con `archivo:línea` y acción requerida. El flujo regresa a `@implement` y vuelve a pasar por `@test` antes de una nueva revisión.
