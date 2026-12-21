#!/usr/bin/env bash
# Produces a zip-aligned unsigned build. Release signing is intentionally external.
set -euo pipefail
cd "$(dirname "$0")"
tools="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}"
platform="${PLATFORM_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex"
if [[ -n "${ECJ_JAR:-}" ]]; then
 java -jar "$ECJ_JAR" -proc:none -1.8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" -d "$work/classes" src/*.java
else
 javac -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" -d "$work/classes" src/*.java
fi
"$tools/aapt2" compile --dir res -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml -o "$work/base.apk" "$work/resources.zip"
"$tools/d8" --min-api 28 --lib "$platform" --output "$work/dex" "$work/classes"/uk/co/itechlounge/omniqora/screens/*.class
python3 - "$work" <<'PY'
import sys, zipfile, pathlib
base = pathlib.Path(sys.argv[1])
with zipfile.ZipFile(base / "base.apk", "a") as package:
    package.write(base / "dex/classes.dex", "classes.dex")
PY
"$tools/zipalign" -f 4 "$work/base.apk" OmniqoraScreens-unsigned.apk
"$tools/zipalign" -c 4 OmniqoraScreens-unsigned.apk
