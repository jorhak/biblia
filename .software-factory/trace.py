#!/usr/bin/env python3
"""Trazabilidad de ejecuciones del pipeline Software Factory."""

import argparse
import datetime
import json
import os
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
RUNS_DIR = BASE_DIR / "runs"
STATUS_FILE = BASE_DIR / "STATUS.md"

PHASES = ["spec", "research", "test_first", "implement", "verify_parallel", "review"]
VALID_STATUSES = {
    "pending",
    "in_progress",
    "passed",
    "failed",
    "blocked",
    "changes_requested",
    "approved",
}
FAILURE_STATUSES = {"failed", "blocked", "changes_requested"}


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def git_head() -> str:
    try:
        out = subprocess.check_output(
            ["git", "log", "-n", "1", "--format=%h"],
            cwd=BASE_DIR.parent,
            stderr=subprocess.DEVNULL,
            text=True,
        )
        return out.strip() or "-"
    except Exception:
        return "-"


def next_run_id() -> str:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d")
    prefix = f"SF-{today}-"
    existing = [
        int(p.stem.split("-")[-1])
        for p in RUNS_DIR.glob(f"{prefix}*.json")
        if p.stem.split("-")[-1].isdigit()
    ]
    seq = (max(existing) + 1) if existing else 1
    return f"{prefix}{seq:03d}"


def load_run(run_id: str) -> dict:
    path = RUNS_DIR / f"{run_id}.json"
    if not path.is_file():
        sys.exit(f"Error: no existe el Run ID {run_id!r} en {RUNS_DIR}")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def save_run(data: dict) -> None:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    path = RUNS_DIR / f"{data['run_id']}.json"
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    render_status_md()


def render_status_md() -> None:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    runs = []
    for p in sorted(RUNS_DIR.glob("*.json"), reverse=True):
        with p.open("r", encoding="utf-8") as f:
            runs.append(json.load(f))

    lines = [
        "---",
        "title: Software Factory - Trazabilidad de Ejecuciones",
        f"updated: {now_iso()}",
        "tags: [software-factory, trazabilidad, gitflow]",
        "---",
        "",
        "# Trazabilidad del Pipeline Software Factory",
        "",
        "| Run ID | Feature | Rama | Fase Actual | Estado | Detenido / Falla en | Commit | Actualizado |",
        "| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
    ]

    for r in runs:
        stopped = r.get("stopped_at")
        stopped_str = (
            f"`{stopped['phase']}`: {stopped['reason']}"
            if stopped
            else "-"
        )
        lines.append(
            f"| `{r['run_id']}` | `{r['feature_id']}` {r['title']} | `{r['branch']}` | "
            f"`{r['current_phase']}` | **{r['status']}** | {stopped_str} | "
            f"`{r.get('last_commit', '-')}` | {r['updated_at']} |"
        )

    if not runs:
        lines.append("| - | Sin ejecuciones registradas | - | - | - | - | - | - |")

    STATUS_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def cmd_init(args: argparse.Namespace) -> None:
    run_id = args.run_id or next_run_id()
    ts = now_iso()
    data = {
        "run_id": run_id,
        "feature_id": args.feature,
        "title": args.title,
        "branch": args.branch,
        "current_phase": "spec",
        "status": "in_progress",
        "stopped_at": None,
        "last_commit": git_head(),
        "created_at": ts,
        "updated_at": ts,
        "phases": {p: {"status": "pending", "attempts": 0} for p in PHASES},
        "history": [
            {
                "timestamp": ts,
                "phase": "spec",
                "status": "in_progress",
                "note": f"Inicio de ejecución para {args.feature}: {args.title}",
                "commit": git_head(),
            }
        ],
    }
    data["phases"]["spec"] = {"status": "in_progress", "attempts": 1}
    save_run(data)
    print(run_id)


def cmd_step(args: argparse.Namespace) -> None:
    if args.phase not in PHASES:
        sys.exit(f"Error: fase inválida {args.phase!r}. Válidas: {', '.join(PHASES)}")
    if args.status not in VALID_STATUSES:
        sys.exit(f"Error: estado inválido {args.status!r}. Válidos: {', '.join(sorted(VALID_STATUSES))}")

    data = load_run(args.run)
    ts = now_iso()
    commit = git_head()

    phase_entry = data["phases"].setdefault(args.phase, {"status": "pending", "attempts": 0})
    if args.status == "in_progress" or phase_entry["attempts"] == 0:
        phase_entry["attempts"] += 1
    phase_entry["status"] = args.status
    if args.note:
        phase_entry["note"] = args.note

    if args.audit:
        audits = {}
        for item in args.audit:
            if "=" in item:
                k, v = item.split("=", 1)
                audits[k.strip()] = v.strip()
        phase_entry["audits"] = audits

    data["current_phase"] = args.phase
    data["status"] = args.status
    data["last_commit"] = commit
    data["updated_at"] = ts

    if args.status in FAILURE_STATUSES:
        data["stopped_at"] = {
            "phase": args.phase,
            "status": args.status,
            "reason": args.note or "Sin detalle",
            "timestamp": ts,
        }
    elif args.status in {"passed", "approved", "in_progress"}:
        data["stopped_at"] = None

    data["history"].append(
        {
            "timestamp": ts,
            "phase": args.phase,
            "status": args.status,
            "note": args.note or "",
            "commit": commit,
        }
    )
    save_run(data)
    print(json.dumps({"run_id": data["run_id"], "phase": args.phase, "status": args.status, "stopped_at": data["stopped_at"]}, ensure_ascii=False))


def cmd_show(args: argparse.Namespace) -> None:
    if args.run:
        print(json.dumps(load_run(args.run), indent=2, ensure_ascii=False))
        return

    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    files = sorted(RUNS_DIR.glob("*.json"))
    if not files:
        print("Sin ejecuciones registradas.")
        return
    for p in files:
        with p.open("r", encoding="utf-8") as f:
            r = json.load(f)
        stopped = f" | DETENIDO en {r['stopped_at']['phase']}: {r['stopped_at']['reason']}" if r.get("stopped_at") else ""
        print(f"{r['run_id']} | {r['feature_id']} | {r['branch']} | {r['current_phase']}:{r['status']}{stopped}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Gestor de trazabilidad Software Factory")
    sub = parser.add_subparsers(dest="command", required=True)

    p_init = sub.add_parser("init", help="Inicia un nuevo Run ID")
    p_init.add_argument("--feature", required=True, help="Identificador de feature (ej. FEAT-001)")
    p_init.add_argument("--title", required=True, help="Título corto del feature")
    p_init.add_argument("--branch", required=True, help="Rama Gitflow (ej. feature/FEAT-001-auth)")
    p_init.add_argument("--run-id", help="Run ID explícito (opcional)")

    p_step = sub.add_parser("step", help="Registra avance o falla en una fase")
    p_step.add_argument("--run", required=True, help="Run ID (ej. SF-20261229-001)")
    p_step.add_argument("--phase", required=True, choices=PHASES)
    p_step.add_argument("--status", required=True, choices=sorted(VALID_STATUSES))
    p_step.add_argument("--note", default="", help="Detalle del resultado o motivo de falla")
    p_step.add_argument("--audit", nargs="*", help="Resultados paralelos clave=valor (ej. seguridad=PASS)")

    p_show = sub.add_parser("show", help="Muestra el estado de uno o todos los runs")
    p_show.add_argument("--run", help="Run ID específico")

    args = parser.parse_args()
    if args.command == "init":
        cmd_init(args)
    elif args.command == "step":
        cmd_step(args)
    elif args.command == "show":
        cmd_show(args)


if __name__ == "__main__":
    main()
