#!/usr/bin/env bash
# Rebuilds ValleyVis's team simulator from the team's code.
#
#   teamsim/build.sh                       # latest ValleyX/FtcRobotController master from GitHub
#   teamsim/build.sh ~/FtcRobotController  # your own checkout, with changes you have not pushed
#   TEAM_REF=my-branch teamsim/build.sh    # another branch
#
# It compiles the team's Team2844_Season2026 code (team2844simple + team2844global, without the
# TeleOps), Pedro Pathing and ValleyLib at the versions the team's Gradle files ask for, plus the
# simulator's stand-ins for the FTC SDK, to JavaScript with TeaVM. The result goes to
# assets/teamsim/ and the web page picks it up on the next load.
# Needs: git, curl, unzip, node 20+, a JDK 17+, Maven.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$HERE/.."
B="$HERE/build"
TEAM_REPO="${TEAM_REPO:-https://github.com/ValleyX/FtcRobotController}"
TEAM_REF="${TEAM_REF:-master}"
export TEAM_MODULE="${TEAM_MODULE:-Team2844_Season2026}"
mkdir -p "$B/deps"

# 1. the team's code
if [ "${1:-}" != "" ]; then
  TEAM_DIR="$(cd "$1" && pwd)"
else
  TEAM_DIR="$B/team"
  if [ -d "$TEAM_DIR/.git" ]; then
    git -C "$TEAM_DIR" fetch -q --depth 1 origin "$TEAM_REF" && git -C "$TEAM_DIR" checkout -q -f FETCH_HEAD
  else
    rm -rf "$TEAM_DIR"
    git clone -q --depth 1 --branch "$TEAM_REF" "$TEAM_REPO" "$TEAM_DIR"
  fi
fi
COMMIT="$(git -C "$TEAM_DIR" rev-parse --short HEAD 2>/dev/null || echo local)"
COMMIT_DATE="$(git -C "$TEAM_DIR" log -1 --format=%cI 2>/dev/null || date -u +%FT%TZ)"
COMMIT_MSG="$(git -C "$TEAM_DIR" log -1 --format=%s 2>/dev/null || echo 'local changes')"
DIRTY="$(git -C "$TEAM_DIR" status --porcelain -- "$TEAM_MODULE" 2>/dev/null | head -1 || true)"
echo "team code: $COMMIT ($COMMIT_DATE) $COMMIT_MSG${DIRTY:+ + uncommitted changes}"

# 2. library versions the team builds with
gradle_version() { grep -ho "$1:[0-9][0-9.]*" "$TEAM_DIR/build.dependencies.gradle" "$TEAM_DIR/$TEAM_MODULE/build.gradle" 2>/dev/null | head -1 | sed "s/.*://"; }
PEDRO="$(gradle_version 'com.pedropathing:core')"; PEDRO="${PEDRO:-3.0.2}"
REVHUB="$(gradle_version 'com.pedropathing:revhub')"; REVHUB="${REVHUB:-3.0.1}"
VALLEYLIB="$(gradle_version 'com.github.ValleyX.valleyLib:core')"; VALLEYLIB="${VALLEYLIB:-2.0.0}"
echo "libraries: Pedro Pathing core $PEDRO, revhub $REVHUB, ValleyLib $VALLEYLIB"

fetch_sources() { # group/artifact version dir
  local dir="$B/deps/$3-$2"
  if [ ! -d "$dir" ]; then
    mkdir -p "$dir"
    curl -fsSL -o "$dir.jar" "https://repo1.maven.org/maven2/$1/$2/$(basename "$1")-$2-sources.jar"
    unzip -q -o "$dir.jar" -d "$dir"
  fi
  rm -rf "$B/deps/$3"; ln -sfn "$dir" "$B/deps/$3"
}
fetch_sources com/pedropathing/core "$PEDRO" pedro-core
fetch_sources com/pedropathing/revhub "$REVHUB" pedro-revhub
if [ ! -d "$B/deps/valleyLib-$VALLEYLIB" ]; then
  git clone -q --depth 1 --branch "$VALLEYLIB" https://github.com/ValleyX/valleyLib "$B/deps/valleyLib-$VALLEYLIB"
fi
rm -rf "$B/deps/valleyLib"; ln -sfn "$B/deps/valleyLib-$VALLEYLIB" "$B/deps/valleyLib"

# 3. gather the sources and generate the glue, 4. compile to JavaScript
node "$HERE/generate.mjs" "$TEAM_DIR" "$B/deps" "$B/src"
(cd "$HERE" && mvn -q -B package)

# 5. publish to the web page
mkdir -p "$ROOT/assets/teamsim"
cp "$B/target/js/teamsim.js" "$ROOT/assets/teamsim/teamsim.js"
node "$HERE/manifest.mjs" "$B/generate-info.json" "$ROOT/assets/teamsim/manifest.json" "$COMMIT" "$COMMIT_DATE" "$COMMIT_MSG" "${DIRTY:+dirty}" "$PEDRO" "$REVHUB" "$VALLEYLIB"
node "$HERE/smoke.mjs" "$ROOT/assets/teamsim/teamsim.js"
echo "wrote assets/teamsim/teamsim.js ($(wc -c < "$ROOT/assets/teamsim/teamsim.js") bytes)"
