---
title: Software Factory - Trazabilidad de Ejecuciones
updated: 2026-12-30T16:44:39Z
tags: [software-factory, trazabilidad, gitflow]
---

# Trazabilidad del Pipeline Software Factory

| Run ID | Feature | Rama | Fase Actual | Estado | Detenido / Falla en | Commit | Actualizado |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `SF-20261229-003` | `FEAT-003` Backend: Postgres + docker-compose con endpoint de versículos | `feature/FEAT-003-backend-postgres-versiculos` | `review` | **changes_requested** | `review`: Reviewer CHANGES_REQUESTED 2026-12-30: #MAYOR versiculo_controller_test.go 329l viola PR gate (YA CORREGIDO: split en 4 archivos <=150l, unit 10/10 PASS); #MENOR total PR 2200/400 (resolucion: split en 3 PRs aprobado por usuario); #MENOR higiene arbol (4 untracked fuera de scope -> .gitignore); #MENOR 404 vs 400 capitulo malformado (no bloquea, CA-6 cumplida). Bucle: implement->verify->review. | `a29f60a` | 2026-12-30T16:44:39Z |
| `SF-20261229-002` | `FEAT-002` Registro de componentes frontend y regla de skills repetitivas | `feature/FEAT-002-skills-component-registry` | `review` | **approved** | - | `1caf35c` | 2026-12-29T12:14:33Z |
| `SF-20261229-001` | `FEAT-001` CI, .githooks y esqueleto base Go/Next.js MVC | `feature/FEAT-001-base-mvc-ci` | `review` | **approved** | - | `53fc680` | 2026-12-29T12:05:15Z |
