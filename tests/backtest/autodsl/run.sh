#!/usr/bin/env bash
# Backtest the plain AutoDsl export (Export → Routine class with the AutoDsl builder).
#
# Writes routines in team 12841's layout (AutoDsl.auto + Pedro's Follower through robot.getFollower()),
# compiles them against Pedro Pathing 3.0.1 and ValleyLib 2.0.0 with stand-ins for team 12841's
# AutoBase, RobotHardware and Constants (same signatures as their repo), then runs a few of them
# closed-loop: Pedro's real Follower and Foresight drive a simulated mecanum robot, ValleyLib's
# real scheduler runs the routine, in real time. It checks every step waited for the robot.
#
#   tests/backtest/autodsl/run.sh            # 30 random routines to compile, seed 2844
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STUBS="$HERE/../stubs"
N="${N:-30}"
SEED="${SEED:-2844}"
WORK="${WORK:-$(mktemp -d)}"
echo "working in $WORK"

if [ ! -d "$WORK/pedro" ]; then
  mkdir -p "$WORK/pedro"
  curl -fsSL -o "$WORK/pedro-core-sources.jar" https://repo1.maven.org/maven2/com/pedropathing/core/3.0.1/core-3.0.1-sources.jar
  unzip -q "$WORK/pedro-core-sources.jar" -d "$WORK/pedro"
fi
if [ ! -d "$WORK/valleyLib" ]; then
  git clone -q --depth 1 --branch 2.0.0 https://github.com/ValleyX/valleyLib "$WORK/valleyLib"
fi

rm -rf "$WORK/gen" "$WORK/out"
mkdir -p "$WORK/gen" "$WORK/out"
node "$HERE/autodsl-check.mjs" gen "$WORK" "$SEED" "$N"

find "$HERE/stubs" "$WORK/gen" "$WORK/pedro/com" \
  "$STUBS/androidx" "$STUBS/org/jetbrains" "$STUBS/com/qualcomm/robotcore/eventloop/opmode/Autonomous.java" \
  "$WORK/valleyLib/valleyLib-core/src/main/java" \
  "$WORK/valleyLib/valleyLib-ftc/src/main/java/com/vcs/valleylib/ftc/pedro" \
  "$WORK/valleyLib/valleyLib-ftc/src/main/java/com/vcs/valleylib/ftc/hardware/FtcSubsystem.java" \
  "$STUBS/com/qualcomm/robotcore/hardware/HardwareMap.java" \
  -name '*.java' > "$WORK/files.txt"
javac -nowarn -d "$WORK/out" @"$WORK/files.txt"
echo "compiled $(find "$WORK/gen" -name '*.java' | wc -l) generated files against Pedro 3.0.1 + ValleyLib 2.0.0"
# the AutoDsl exports must not need valleyLib-ftc (no PedroSubsystem, no PedroAutoDsl)
if grep -rl "com.vcs.valleylib.ftc" "$WORK/gen" | grep -v "/pedrodsl/"; then echo "AutoDsl export uses valleyLib-ftc"; exit 1; fi
echo "  none of the AutoDsl exports import anything from valleyLib-ftc"

echo "running $(wc -l < "$WORK/runs.txt") OpModes closed-loop in real time..."
java -cp "$WORK/out" autodsl.RunCheck $(cat "$WORK/runs.txt") > "$WORK/java.txt"
node "$HERE/autodsl-check.mjs" compare "$WORK"
