#!/usr/bin/env bash
set -euo pipefail

python3 -c '
import json, os, re, subprocess, sys

try:
    payload = json.load(sys.stdin)
except Exception:
    print(json.dumps({"decision": "allow"}))
    sys.exit(0)

cmd = (payload.get("toolCall", {}).get("args", {}) or {}).get("CommandLine", "")
cwd = payload.get("cwd") or os.getcwd()

def current_branch():
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"],
            cwd=cwd,
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
    except Exception:
        return ""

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

allowed_git = {"init", "status", "add", "commit", "log", "diff", "branch", "checkout", "merge"}
target_branch = current_branch()
for segment in re.split(r"(?:&&|\|\||[;|])", cmd):
    chk = re.match(r"^\s*(?:sudo\s+)?git\s+checkout\s+(?:-b\s+)?([^\s]+)", segment)
    if chk:
        target_branch = chk.group(1)
    m = re.match(r"^\s*(?:sudo\s+)?git\s+([a-zA-Z0-9-]+)(.*)", segment)
    if not m:
        continue
    subcmd, rest = m.group(1), m.group(2)
    if subcmd not in allowed_git:
        print(json.dumps({
            "decision": "ask",
            "reason": f"Comando git {subcmd!r} fuera de la lista permitida (init, status, add, commit, log -n, commit --amend, diff, branch, checkout, merge feature/* -> develop|qa)."
        }))
        sys.exit(0)
    if subcmd == "merge":
        if target_branch == "main":
            print(json.dumps({
                "decision": "deny",
                "reason": "Bloqueado por Gitflow: prohibido hacer merge directo hacia main. Usa Pull Request."
            }))
            sys.exit(0)
        if re.search(r"\b(develop|qa)\b", rest) and target_branch not in ("develop", "qa"):
            print(json.dumps({
                "decision": "deny",
                "reason": "Bloqueado por Gitflow: no se permite hacer merge de develop/qa hacia main."
            }))
            sys.exit(0)

print(json.dumps({"decision": "allow"}))
'
