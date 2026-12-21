#!/usr/bin/env bash
# Compiles the presets' exported Java against the team's real team2844 code (the sources
# teamsim/build.sh gathers: the team's code, Pedro, ValleyLib and the FTC SDK stand-ins).
# Run teamsim/build.sh first.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
SRC="$ROOT/teamsim/build/src"
[ -d "$SRC/org/firstinspires/ftc/team2844" ] || { echo "run teamsim/build.sh first"; exit 1; }
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
node "$ROOT/tests/backtest/team2844/export.mjs" "$OUT"
for layout in flat team; do
  find "$OUT/$layout" -name '*.java' > "$OUT/$layout.txt"
  javac -nowarn -proc:none -d "$OUT/classes-$layout" -sourcepath "$OUT/$layout:$SRC" @"$OUT/$layout.txt"
  echo "ok: $layout layout compiles against team2844 ($(wc -l < "$OUT/$layout.txt") files)"
done
