---
description: Audita cambios y emite veredicto de calidad (APPROVE / CHANGES_REQUESTED) con @reviewer
agent: reviewer
subtask: true
---

Audita el estado actual del repositorio (diff, archivos modificados, tamaño de PR con `python3 .software-factory/pr_check.py` y pruebas) siguiendo la skill `code-review-gate`:

$ARGUMENTS

Emite el veredicto (`APPROVE` o `CHANGES_REQUESTED`) con hallazgos clasificados y `archivo:línea`. No modifiques código directamente.
