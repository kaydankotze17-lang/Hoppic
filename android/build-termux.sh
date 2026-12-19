#!/usr/bin/env bash
set -euo pipefail

# One-command HopPic Android APK builder for Termux (Android arm64) or Linux
HOPPIC_URL="${1:-https://ais-pre-prug7ar4s5nsweug6fobd6-518905199253.europe-west2.run.app}"
BUILD_TYPE="${2:-debug}"

echo "==> Building HopPic Android ($BUILD_TYPE)"
echo "==> Target URL: $HOPPIC_URL"

if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/android-sdk" ]; then
  export ANDROID_HOME="$HOME/android-sdk"
  export ANDROID_SDK_ROOT="$HOME/android-sdk"
fi

if [ -n "${ANDROID_HOME:-}" ]; then
  echo "sdk.dir=$ANDROID_HOME" > local.properties
  echo "==> Wrote local.properties with sdk.dir=$ANDROID_HOME"
elif [ ! -f local.properties ]; then
  echo "WARN: ANDROID_HOME is not set and local.properties is missing."
  echo "      Point local.properties to your Android SDK (e.g. sdk.dir=/data/data/com.termux/files/home/android-sdk)"
fi

if command -v gradle >/dev/null 2>&1; then
  GRADLE_CMD="gradle"
elif [ -x "./gradlew" ]; then
  GRADLE_CMD="./gradlew"
else
  echo "ERROR: Install gradle in Termux first: pkg install openjdk-17 gradle"
  exit 1
fi

EXTRA_ARGS="-PhoppicUrl=$HOPPIC_URL --no-daemon"
if command -v aapt2 >/dev/null 2>&1; then
  EXTRA_ARGS="$EXTRA_ARGS -Pandroid.aapt2FromMavenOverride=$(command -v aapt2)"
fi

if [ "$BUILD_TYPE" = "release" ]; then
  $GRADLE_CMD assembleRelease $EXTRA_ARGS
  echo "==> APK ready at: app/build/outputs/apk/release/app-release-unsigned.apk"
else
  $GRADLE_CMD assembleDebug $EXTRA_ARGS
  echo "==> APK ready at: app/build/outputs/apk/debug/app-debug.apk"
fi
