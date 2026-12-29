---
name: software-factory-pipeline
description: >-
  Orquesta el ciclo completo de la Software Factory (Spec -> Research -> Test -> Implement -> Verify -> Review).
  Úsala cuando el orquestador coordine una nueva funcionalidad, refactor o corrección compleja.
---

# Software Factory Pipeline

Procedimiento estándar de producción para entregar cambios verificados con compuertas de calidad (*quality gates*).

## Fases del Pipeline

0. **Trazabilidad y Rama Gitflow**
   - Crear rama desde `develop`: `git checkout -b feature/<FEAT-ID>-<slug>`.
   - Inicializar Run ID: `python3 .software-factory/trace.py init --feature <FEAT-ID> --title "<título>" --branch feature/<FEAT-ID>-<slug>`.
   - En **cada** transición de fase (éxito o falla), actualizar con `python3 .software-factory/trace.py step --run <RUN_ID> --phase <fase> --status <estado> --note "..."`.

1. **Spec (`@architect`)**
   - Entrada: Solicitud del usuario.
   - Salida: Alcance, contratos, criterios de aceptación numerados y plan de tareas atómicas.
   - Compuerta: Cada tarea debe tener archivos objetivo y criterio de verificación claros.

2. **Research (`@research`)**
   - Entrada: Preguntas técnicas y rutas candidatas.
   - Salida: Mapa de archivos (`archivo:línea`), patrones existentes, dependencias y riesgos.
   - Compuerta: Sin suposiciones sin fuente citada.

3. **Test-First (`@test`)**
   - Entrada: Criterios de aceptación y mapa de `@research`.
   - Salida: Casos de prueba (normales, borde y error) y verificación inicial (baseline o fallo esperado).

4. **Implement (`@implement`)**
   - Entrada: Una tarea atómica a la vez, con su especificación y contexto.
   - Salida: Cambios mínimos y limpios en los archivos objetivo.

5. **Verify & Auditorías Paralelas (`@test`)**
   - Entrada: Código modificado.
   - Salida: Ejecución real de pruebas (conteo exacto de aprobadas/fallidas) + resultado de las 6 auditorías en paralelo (`parallel-quality-audits`: **Seguridad**, **UX**, **UI**, **Arquitectura**, **System Design**, **Patrones de Diseño**).
   - Compuerta: Si hay fallos en pruebas o hallazgos bloqueantes, volver a **Implement**.

6. **Review (`@reviewer`)**
   - Entrada: Diff completo, especificación, resultado de pruebas y reporte de las 6 auditorías paralelas.
   - Salida: Veredicto `APPROVE` o `CHANGES_REQUESTED`.
   - Bucle de retroalimentación: Si es `CHANGES_REQUESTED`, volver a **Implement (`@implement`)** → **Verify & Auditorías Paralelas (`@test`)** → **Review (`@reviewer`)** hasta obtener `APPROVE`.
   - **Integración Gitflow**: Tras `APPROVE`, integrar `feature/<FEAT-ID>-<slug>` con `git merge --no-ff` en `develop` y `qa`. Para pasar a `main`, crear **Pull Request** (prohibido merge directo desde `develop` o `qa`).
