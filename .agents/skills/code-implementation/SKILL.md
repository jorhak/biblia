---
name: code-implementation
description: >-
  Estándar de implementación limpia: leer antes de editar, respetar convenciones, evitar duplicación y validar sintaxis.
  Úsala cuando @implement ejecute tareas de código o refactorización.
---

# Implementación Limpia

## Flujo de Trabajo

1. **Leer Contexto**: Inspecciona los archivos objetivo y sus callers antes de escribir una sola línea.
2. **Cambio Mínimo**: Implementa únicamente lo necesario para la tarea atómica asignada.
3. **Calidad**:
   - Reutiliza helpers y patrones ya presentes en el repositorio.
   - Extrae funciones si dos bloques repiten lógica.
   - Usa retornos tempranos (*early returns*) para mantener el anidamiento bajo.
   - Preserva comentarios y docstrings existentes no relacionados con el cambio.
4. **Auto-verificación**:
   - Comprueba sintaxis/linting del lenguaje modificado (por ejemplo `python3 -m py_compile`, `node --check`, validación JSON).
   - Reporta exactamente qué archivos se crearon o editaron y qué se comprobó.
