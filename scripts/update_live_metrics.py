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
      .dot {{ animation: pulse 1s ease-in-out infinite; }}
      @keyframes pulse {{ 0%,100% {{ opacity: 1; }} 50% {{ opacity: .25; }} }}
    </style>
  </defs>
  <rect width="720" height="300" rx="18" fill="url(#bg)"/>
  <circle class="dot" cx="34" cy="42" r="7" fill="#5eead4"/>
  <text x="50" y="47" class="live">LIVE · TRACKED SOURCE</text>
  <text x="34" y="78" class="title">MediCare code metrics</text>
  <text x="520" y="78" class="title">{total_files:,} files</text>
  <text x="520" y="102" class="value">{total_lines:,} lines</text>
  {''.join(parts)}
  <text x="34" y="276" class="live">Counts refresh on push · schedule · local 1-second watcher</text>
</svg>
'''


def update_readme(rows: list[tuple[str, int, int]], total_files: int, total_lines: int) -> None:
    text = README.read_text("utf-8")
    start_marker = "<!-- LIVE_METRICS_START -->"
    end_marker = "<!-- LIVE_METRICS_END -->"

    table = f'''{start_marker}
![Live code metrics](assets/medicare-live-metrics.svg)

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


def update() -> tuple[list[tuple[str, int, int]], int, int]:
    rows, total_files, total_lines = metrics()
    SVG.parent.mkdir(parents=True, exist_ok=True)
    SVG.write_text(make_svg(rows, total_files, total_lines), "utf-8")
    update_readme(rows, total_files, total_lines)
    return rows, total_files, total_lines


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
            rows, files, lines = update()
            print(f"{time.strftime('%H:%M:%S')} · {files} files · {lines:,} lines", end="\r", flush=True)
        except Exception as exc:
            print(f"\nMetric update error: {exc}", flush=True)
        time.sleep(1)


if __name__ == "__main__":
    main()
