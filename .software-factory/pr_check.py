#!/usr/bin/env python3
"""Valida que el diff para Pull Request hacia main no supere el estándar de líneas."""

import argparse
import fnmatch
import subprocess
import sys
from pathlib import Path

DEFAULT_MAX_PR_LINES = 400
DEFAULT_MAX_FILE_LINES = 300
DEFAULT_MAX_FILE_DIFF = 150

IGNORED_PATTERNS = [
    "*.csv",
    "datos.js",
    # Harnesses de prueba (decisión usuario 2026-12-31): no cuentan para el
    # estándar anti-fatiga; siguen limitados a <=150 líneas por archivo por convención.
    "frontend/scripts/*",
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "go.sum",
    "*.drawio",
]


def is_ignored(path: str) -> bool:
    name = Path(path).name
    return any(fnmatch.fnmatch(path, p) or fnmatch.fnmatch(name, p) for p in IGNORED_PATTERNS)


def main() -> None:
    parser = argparse.ArgumentParser(description="Validador de tamaño de Pull Request")
    parser.add_argument("--base", default="main", help="Rama base para comparar (default: main)")
    parser.add_argument("--head", default="HEAD", help="Rama o commit objetivo (default: HEAD)")
    parser.add_argument("--max-pr-lines", type=int, default=DEFAULT_MAX_PR_LINES)
    parser.add_argument("--max-file-lines", type=int, default=DEFAULT_MAX_FILE_LINES)
    parser.add_argument("--max-file-diff", type=int, default=DEFAULT_MAX_FILE_DIFF)
    args = parser.parse_args()

    try:
        out = subprocess.check_output(
            ["git", "diff", "--numstat", f"{args.base}...{args.head}"],
            stderr=subprocess.PIPE,
            text=True,
        )
    except subprocess.CalledProcessError as exc:
        sys.exit(f"Error ejecutando git diff: {exc.stderr.strip()}")

    total_diff = 0
    violations = []
    file_stats = []

    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) != 3:
            continue
        added_s, deleted_s, path = parts
        if added_s == "-" or deleted_s == "-" or is_ignored(path):
            continue
        added, deleted = int(added_s), int(deleted_s)
        diff_lines = added + deleted
        total_diff += diff_lines
        file_stats.append((path, added, deleted, diff_lines))

        if diff_lines > args.max_file_diff:
            violations.append(
                f"  - {path}: diff de {diff_lines} líneas (+{added}/-{deleted}) supera máximo por archivo ({args.max_file_diff})."
            )

        file_path = Path(path)
        if file_path.is_file() and file_path.suffix.lower() in {".go", ".ts", ".tsx", ".js", ".jsx", ".py", ".sh"}:
            line_count = len(file_path.read_text(encoding="utf-8", errors="ignore").splitlines())
            if line_count > args.max_file_lines:
                violations.append(
                    f"  - {path}: {line_count} líneas totales supera el estándar de archivo fuente ({args.max_file_lines})."
                )

    if total_diff > args.max_pr_lines:
        violations.insert(
            0,
            f"  - Total del PR: {total_diff} líneas modificadas supera el estándar máximo ({args.max_pr_lines}). Divide el cambio en PRs más pequeños.",
        )

    print(f"PR Check ({args.base}...{args.head}): {total_diff}/{args.max_pr_lines} líneas totales en {len(file_stats)} archivo(s).")
    for path, added, deleted, diff_lines in file_stats:
        print(f"  {path}: +{added} -{deleted} ({diff_lines})")

    if violations:
        print("\nFAIL - Estándar de líneas para Pull Request excedido:")
        print("\n".join(violations))
        sys.exit(1)

    print("\nPASS - El Pull Request cumple con el estándar de líneas.")


if __name__ == "__main__":
    main()
