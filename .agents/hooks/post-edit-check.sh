#!/usr/bin/env bash
set -euo pipefail

python3 -c '
import json, os, shutil, subprocess, sys
import xml.etree.ElementTree as ET

try:
    payload = json.load(sys.stdin)
except Exception:
    print("{}")
    sys.exit(0)

args = payload.get("toolCall", {}).get("args", {}) or {}
path = args.get("Path", "")

if not path or not os.path.isfile(path):
    print("{}")
    sys.exit(0)

ext = os.path.splitext(path)[1].lower()
err = None

if ext == ".py":
    res = subprocess.run(["python3", "-m", "py_compile", path], capture_output=True, text=True)
    if res.returncode != 0:
        err = res.stderr.strip() or "Error de sintaxis Python"
elif ext == ".json":
    try:
        with open(path, "r", encoding="utf-8") as f:
            json.load(f)
    except Exception as exc:
        err = f"JSON inválido en {path}: {exc}"
elif ext == ".sh":
    res = subprocess.run(["bash", "-n", path], capture_output=True, text=True)
    if res.returncode != 0:
        err = res.stderr.strip() or "Error de sintaxis Bash"
elif ext == ".go" and shutil.which("gofmt"):
    res = subprocess.run(["gofmt", "-l", path], capture_output=True, text=True)
    if res.returncode != 0:
        err = res.stderr.strip() or "Error de sintaxis Go"
elif ext in (".drawio", ".dio"):
    try:
        ET.parse(path)
    except Exception as exc:
        err = f"XML draw.io inválido en {path}: {exc}"

if err:
    sys.stderr.write(f"[post-edit-check] {err}\n")

print("{}")
'
