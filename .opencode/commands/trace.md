---
description: Muestra la trazabilidad del pipeline Software Factory (Run IDs, fases, fallas y dónde se detuvo)
agent: orquestador
---

Consulta el estado actual de trazabilidad ejecutando:

`python3 .software-factory/trace.py show`

Si se proporcionó un Run ID en `$ARGUMENTS`, ejecuta:

`python3 .software-factory/trace.py show --run $ARGUMENTS`

Resume claramente:
1. Qué **Run ID / Feature ID** está activo o detenido.
2. En qué **fase exacta** se detuvo o falló (y el motivo).
3. En qué **rama Gitflow** y **commit** se encuentra.
4. Siguiente acción recomendada para reanudar o cerrar.
