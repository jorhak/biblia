#!/usr/bin/env bash
set -euo pipefail

# Consume stdin payload
cat >/dev/null

cat <<'JSON'
{
  "injectSteps": [
    {
      "systemMessage": {
        "systemMessage": "Software Factory activa (AGENTS.md). Roles: orquestador, architect, research, test, implement, reviewer. Pipeline: Spec -> Research -> Test -> Implement -> Verify + 6 Auditorías Paralelas (Seguridad, UX, UI, Arquitectura, System Design, Patrones) -> Review (bucle a Implement hasta APPROVE)."
      }
    }
  ]
}
JSON
