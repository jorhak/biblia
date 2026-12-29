---
name: adversarial-testing
description: >-
  Metodología de pruebas adversariales: diseño de casos borde, ejecución de suites y reporte reproducible.
  Úsala cuando @test valide requisitos, diseñe pruebas o verifique cambios tras una implementación.
---

# Pruebas Adversariales

## Principio
Asume que la implementación tiene fallos ocultos en los límites hasta que la ejecución demuestre lo contrario.

## Pasos

1. **Mapear Criterios**: Convierte cada criterio de aceptación en al menos un caso positivo y un caso negativo/borde.
2. **Cubrir Casos Borde**:
   - Entradas vacías, nulas o malformadas.
   - Límites de tamaño, caracteres especiales, codificación UTF-8.
   - Errores de E/S, rutas inexistentes o estados parciales.
3. **Ejecutar Suite y Auditorías Paralelas**:
   - Corre el comando exacto de pruebas después de la última edición sin relajar aserciones.
   - Lanza en paralelo las 6 auditorías de `parallel-quality-audits`: **Seguridad**, **UX**, **UI**, **Arquitectura**, **System Design** y **Patrones de Diseño**.
4. **Reportar con Evidencia**:
   - Comando ejecutado.
   - Total de casos ejecutados, aprobados, fallidos y omitidos.
   - Resultado (`PASS`/`FAIL`/`N/A`) de cada una de las 6 auditorías paralelas.
   - Para cada fallo: pasos exactos de reproducción, resultado esperado vs observado.
