#!/usr/bin/env python3
"""Keep README live-code metrics and an animated SVG in sync.

Normal mode updates once. --watch updates approximately once per second while running.
GitHub workflows can run normal mode on push and schedule.
"""

from __future__ import annotations

import argparse
import html
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
README = ROOT / "README.md"
SVG = ROOT / "assets" / "medicare-live-metrics.svg"

SOURCE_SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".css", ".sql", ".py", ".sh"}
EXCLUDED_PARTS = {".next", "node_modules", "dist", "coverage", "build", ".git"}

SCOPES = (
    ("Frontend source", ("frontend/app", "frontend/components", "frontend/lib", "frontend/store", "frontend/hooks", "frontend/types")),
    ("Worker source", ("workers/api/src",)),
    ("Worker test files", ("workers/api/test",)),
    ("SQL migrations", ("workers/api/migrations",)),
    ("Live helper scripts", ("scripts",)),
)


def tracked_files() -> list[Path]:
    raw = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z"], text=False)
    names = raw.decode("utf-8", "surrogateescape").split("\0")
    return [ROOT / name for name in names if name]


def count_scope(prefixes: tuple[str, ...]) -> tuple[int, int]:
    files: list[Path] = []
    for path in tracked_files():
        rel = path.relative_to(ROOT).as_posix()
        if not any(rel.startswith(prefix + "/") or rel == prefix for prefix in prefixes):
            continue
        if prefixes == ("workers/api/test",):
            if not path.name.endswith(".test.ts"):
                continue
        elif path.suffix not in SOURCE_SUFFIXES:
            continue
        if any(part in EXCLUDED_PARTS for part in path.parts):
            continue
        if path.is_file():
            files.append(path)

    line_count = 0
    for path in files:
        try:
            line_count += sum(1 for _ in path.open("rb"))
        except OSError:
            pass
    return len(files), line_count


def metrics() -> tuple[list[tuple[str, int, int]], int, int]:
    rows: list[tuple[str, int, int]] = []
    total_files = 0
    total_lines = 0
    for label, prefixes in SCOPES:
        files, lines = count_scope(prefixes)
        rows.append((label, files, lines))
        total_files += files
        total_lines += lines
    return rows, total_files, total_lines


<<<<<<< HEAD
def repository_metrics() -> tuple[int, int, int, int, int, int]:
    code_suffixes = {
        ".c", ".cc", ".cpp", ".cxx", ".h", ".hpp", ".java", ".go", ".rs",
        ".kt", ".kts", ".swift", ".rb", ".php", ".ts", ".tsx", ".js", ".jsx",
        ".mjs", ".py", ".sh", ".sql", ".css", ".html",
    }
    text_files = text_lines = 0
    code_files = code_lines = 0
    json_files = json_lines = 0

    for path in tracked_files():
        if any(part in EXCLUDED_PARTS for part in path.parts):
            continue
        try:
            data = path.read_bytes()
        except OSError:
            continue
        if not data or b"\0" in data:
            continue
        try:
            data.decode("utf-8")
        except UnicodeDecodeError:
            continue
        lines = len(data.splitlines())
        text_files += 1
        text_lines += lines
        suffix = path.suffix.lower()
        if suffix in code_suffixes:
            code_files += 1
            code_lines += lines
        if suffix == ".json":
            json_files += 1
            json_lines += lines

    return text_files, text_lines, code_files, code_lines, json_files, json_lines


def make_svg(text_files: int, text_lines: int, code_files: int, code_lines: int, json_files: int, json_lines: int) -> str:
    remaining_files = text_files - code_files - json_files
    remaining_lines = text_lines - code_lines - json_lines

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="760" height="330" viewBox="0 0 760 330" role="img" aria-label="MediCare repository-wide code metrics">
  <defs>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#94a3b8" flood-opacity="0.35"/>
    </filter>
    <style>
      .title {{ fill: #0f172a; font: 700 22px system-ui, sans-serif; }}
      .live {{ fill: #166534; font: 700 13px system-ui, sans-serif; }}
      .label {{ fill: #475569; font: 650 15px system-ui, sans-serif; }}
      .value {{ fill: #0f172a; font: 800 16px ui-monospace, monospace; }}
=======
def make_svg(rows: list[tuple[str, int, int]], total_files: int, total_lines: int) -> str:
    labels = ("Frontend", "Worker", "Tests", "Migrations", "Scripts")
    values = [f"{f} files · {lines:,} lines" for _, f, lines in rows]
    parts = []
    y = 96
    for label, value in zip(labels, values):
        parts.append(f'<text x="34" y="{y}" class="label">{html.escape(label)}</text>')
        parts.append(f'<text x="240" y="{y}" class="value">{html.escape(value)}</text>')
        y += 34

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="720" height="300" viewBox="0 0 720 300" role="img" aria-label="MediCare live code metrics">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#12372f"/>
    </linearGradient>
    <style>
      .title {{ fill: #fff; font: 700 22px system-ui, sans-serif; }}
      .live {{ fill: #5eead4; font: 700 13px system-ui, sans-serif; }}
      .label {{ fill: #94a3b8; font: 600 15px system-ui, sans-serif; }}
      .value {{ fill: #e2e8f0; font: 700 15px ui-monospace, monospace; }}
>>>>>>> origin/main
      .dot {{ animation: pulse 1s ease-in-out infinite; }}
      @keyframes pulse {{ 0%,100% {{ opacity: 1; }} 50% {{ opacity: .25; }} }}
    </style>
  </defs>
<<<<<<< HEAD
  <rect x="1" y="1" width="758" height="328" rx="18" fill="#ffffff" stroke="#dbe3ea" filter="url(#shadow)"/>
  <circle class="dot" cx="34" cy="42" r="7" fill="#16a34a"/>
  <text x="50" y="47" class="live">LIVE · TRACKED REPOSITORY TEXT</text>
  <text x="34" y="82" class="title">Repository total</text>
  <text x="510" y="82" class="title">{text_files:,} files</text>
  <text x="510" y="108" class="value">{text_lines:,} lines</text>

  <text x="34" y="148" class="label">Code</text>
  <text x="510" y="148" class="value">{code_files:,} files · {code_lines:,} lines</text>
  <text x="34" y="188" class="label">JSON data and configuration</text>
  <text x="510" y="188" class="value">{json_files:,} files · {json_lines:,} lines</text>
  <text x="34" y="228" class="label">Markdown, YAML, SQL and other text</text>
  <text x="510" y="228" class="value">{remaining_files:,} files · {remaining_lines:,} lines</text>
  <text x="34" y="278" class="live">Refresh: Git push · every 15 minutes · local 1-second watcher</text>
  <text x="34" y="304" class="label">Generated dependencies and build output excluded</text>
=======
  <rect width="720" height="300" rx="18" fill="url(#bg)"/>
  <circle class="dot" cx="34" cy="42" r="7" fill="#5eead4"/>
  <text x="50" y="47" class="live">LIVE · TRACKED SOURCE</text>
  <text x="34" y="78" class="title">MediCare code metrics</text>
  <text x="520" y="78" class="title">{total_files:,} files</text>
  <text x="520" y="102" class="value">{total_lines:,} lines</text>
  {''.join(parts)}
  <text x="34" y="276" class="live">Counts refresh on push · schedule · local 1-second watcher</text>
>>>>>>> origin/main
</svg>
'''


<<<<<<< HEAD
def update_readme(text_files: int, text_lines: int, code_files: int, code_lines: int, json_files: int, json_lines: int) -> None:
    text = README.read_text("utf-8")
    start_marker = "<!-- LIVE_METRICS_START -->"
    end_marker = "<!-- LIVE_METRICS_END -->"
    remaining_files = text_files - code_files - json_files
    remaining_lines = text_lines - code_lines - json_lines
=======
def update_readme(rows: list[tuple[str, int, int]], total_files: int, total_lines: int) -> None:
    text = README.read_text("utf-8")
    start_marker = "<!-- LIVE_METRICS_START -->"
    end_marker = "<!-- LIVE_METRICS_END -->"
>>>>>>> origin/main

    table = f'''{start_marker}
![Live code metrics](assets/medicare-live-metrics.svg)

<<<<<<< HEAD
The repository-wide count covers tracked UTF-8 text files, including source, JSON datasets/configuration, Markdown, YAML, SQL, shell, and other text. Generated dependencies and build output are excluded.

| Repository category | Files | Physical lines |
|---|---:|---:|
| **All tracked text** | **{text_files:,}** | **{text_lines:,}** |
| Code | {code_files:,} | {code_lines:,} |
| JSON data and configuration | {json_files:,} | {json_lines:,} |
| Markdown, YAML, SQL and other text | {remaining_files:,} | {remaining_lines:,} |

> **Metric scope:** physical line counts include whitespace and comments. Binary files, generated dependencies, `.next`, `node_modules`, build output, coverage, and cache directories are excluded. The card refreshes on Git push, every 15 minutes in GitHub Actions, and every second from the local watcher.
=======
Metrics below count tracked application source and test files only. Generated dependencies, build output, uploads, datasets, reports, and the earlier self-hosted stack are excluded.

| Scope | Files | Physical lines |
|---|---:|---:|
| Frontend source (`app`, `components`, `lib`, `store`, `hooks`, `types`) | {rows[0][1]:,} | {rows[0][2]:,} |
| Worker source (`workers/api/src`) | {rows[1][1]:,} | {rows[1][2]:,} |
| Worker test files (`workers/api/test/*.test.ts`) | {rows[2][1]:,} | {rows[2][2]:,} |
| SQL migrations (`workers/api/migrations`) | {rows[3][1]:,} | {rows[3][2]:,} |
| Live helper scripts (`scripts`) | {rows[4][1]:,} | {rows[4][2]:,} |
| **Live application scope total** | **{total_files:,}** | **{total_lines:,}** |

> **Metric scope:** physical line counts include whitespace and comments. Test declarations are reported separately in the Testing section. The metrics refresh on every push and on a scheduled run.
>>>>>>> origin/main
{end_marker}'''

    if start_marker in text and end_marker in text:
        before = text.split(start_marker, 1)[0]
        after = text.split(end_marker, 1)[1]
        text = before + table + after
    else:
        heading = "## Live code metrics"
        if heading not in text:
            raise RuntimeError("README is missing '## Live code metrics'")
        section_start = text.index(heading)
        next_separator = text.find("\n---\n", section_start)
        if next_separator == -1:
            raise RuntimeError("Could not find end of Live code metrics section")
        text = text[:section_start] + heading + "\n\n" + table + text[next_separator:]

    README.write_text(text, "utf-8")


<<<<<<< HEAD
def update() -> tuple[int, int, int, int, int, int]:
    text_files, text_lines, code_files, code_lines, json_files, json_lines = repository_metrics()
    SVG.parent.mkdir(parents=True, exist_ok=True)
    SVG.write_text(make_svg(text_files, text_lines, code_files, code_lines, json_files, json_lines), "utf-8")
    update_readme(text_files, text_lines, code_files, code_lines, json_files, json_lines)
    return text_files, text_lines, code_files, code_lines, json_files, json_lines
=======
def update() -> tuple[list[tuple[str, int, int]], int, int]:
    rows, total_files, total_lines = metrics()
    SVG.parent.mkdir(parents=True, exist_ok=True)
    SVG.write_text(make_svg(rows, total_files, total_lines), "utf-8")
    update_readme(rows, total_files, total_lines)
    return rows, total_files, total_lines
>>>>>>> origin/main


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--watch", action="store_true", help="Update README and SVG every second")
    args = parser.parse_args()

    if not args.watch:
        update()
        return

    print("Watching tracked live source; refreshing every second. Press Ctrl+C to stop.")
    while True:
        try:
<<<<<<< HEAD
            text_files, text_lines, code_files, code_lines, json_files, json_lines = update()
            print(f"{time.strftime('%H:%M:%S')} · {text_files} files · {text_lines:,} lines", end="\r", flush=True)
=======
            rows, files, lines = update()
            print(f"{time.strftime('%H:%M:%S')} · {files} files · {lines:,} lines", end="\r", flush=True)
>>>>>>> origin/main
        except Exception as exc:
            print(f"\nMetric update error: {exc}", flush=True)
        time.sleep(1)


if __name__ == "__main__":
    main()
