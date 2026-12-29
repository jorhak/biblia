---
description: Ejecuta el pipeline completo de Software Factory (Spec -> Research -> Test -> Implement -> Verify -> Review)
agent: orquestador
---

Inicia el pipeline de **Software Factory** para el siguiente objetivo:

$ARGUMENTS

Sigue estrictamente las fases del pipeline (`software-factory-pipeline`) con trazabilidad:
0. Crea rama Gitflow `feature/<FEAT-ID>-<slug>` desde `develop` e inicia el **Run ID** con `python3 .software-factory/trace.py init ...`. Registra cada cambio de fase o falla con `trace.py step ...`.
1. Delega a `@architect` la especificación técnica (MVC, OWASP Top 10), criterios de aceptación y plan atómico.
2. Delega a `@research` el mapeo del repositorio con fuentes citadas.
3. Delega a `@test` el diseño de casos de prueba (normales y borde).
4. Delega a `@implement` la implementación por tareas atómicas.
5. Delega a `@test` la ejecución de pruebas y las 6 auditorías en paralelo (`parallel-quality-audits`: Seguridad, UX, UI, Arquitectura, System Design, Patrones de Diseño).
6. Delega a `@reviewer` la auditoría contra la especificación. Si emite `CHANGES_REQUESTED`, repite `@implement` → `@test` → `@reviewer` hasta obtener `APPROVE`.
