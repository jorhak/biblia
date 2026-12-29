#!/usr/bin/env bash
set -euo pipefail

python3 -c '
import json, re, sys

try:
    payload = json.load(sys.stdin)
except Exception:
    print(json.dumps({"decision": "allow"}))
    sys.exit(0)

cmd = (payload.get("toolCall", {}).get("args", {}) or {}).get("CommandLine", "")

deny_patterns = [
    (r"\brm\s+-rf\s+/(?:\s|$)", "Bloqueado: rm -rf sobre la raíz del sistema."),
    (r":\(\)\s*\{\s*:\|:\s*&\s*\}\s*;:", "Bloqueado: fork bomb detectada."),
    (r"\bmkfs\.", "Bloqueado: formateo de sistema de archivos."),
    (r"\bdd\s+if=.*\bof=/dev/", "Bloqueado: escritura directa a dispositivo de bloque."),
]

for pattern, reason in deny_patterns:
    if re.search(pattern, cmd):
        print(json.dumps({"decision": "deny", "reason": reason}))
        sys.exit(0)

ask_patterns = [
    (r"\bgit\s+push\s+.*(--force|-f)\b", "Confirmar git push --force."),
    (r"\bgit\s+reset\s+--hard\b", "Confirmar git reset --hard."),
    (r"\brm\s+-rf\b", "Confirmar eliminación recursiva forzada (rm -rf)."),
]

for pattern, reason in ask_patterns:
    if re.search(pattern, cmd):
        print(json.dumps({"decision": "ask", "reason": reason}))
        sys.exit(0)

allowed_git = {"init", "status", "add", "commit", "log", "branch", "checkout"}
for segment in re.split(r"(?:&&|\|\||[;|])", cmd):
    m = re.match(r"^\s*(?:sudo\s+)?git\s+([a-zA-Z0-9-]+)", segment)
    if m and m.group(1) not in allowed_git:
        print(json.dumps({
            "decision": "ask",
            "reason": f"Comando git {m.group(1)!r} fuera de la lista permitida (init, status, add, commit, log -n, commit --amend, branch, checkout)."
        }))
        sys.exit(0)

print(json.dumps({"decision": "allow"}))
'
