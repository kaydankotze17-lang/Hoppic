#!/usr/bin/env bash
set -euo pipefail

# One-command HopPic Android APK builder for Termux (Android arm64) or Linux.
# Usage:
#   ./build-termux.sh                          # build debug APK for default URL
#   ./build-termux.sh --install-sdk            # download Android SDK 35 into ~/android-sdk & build
#   ./build-termux.sh <url> [debug|release]    # override target URL / build type

DEFAULT_URL="https://hoppic.kaydankotze17.workers.dev"
COMPILE_SDK="35"
BUILD_TOOLS="35.0.0"
CMDLINE_TOOLS_URL="https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"

INSTALL_SDK=0
ARGS=()
for arg in "$@"; do
  if [ "$arg" = "--install-sdk" ]; then
    INSTALL_SDK=1
  else
    ARGS+=("$arg")
  fi
done

HOPPIC_URL="${ARGS[0]:-$DEFAULT_URL}"
BUILD_TYPE="${ARGS[1]:-debug}"

echo "==> Building HopPic Android ($BUILD_TYPE)"
echo "==> Target URL: $HOPPIC_URL"

detect_sdk_dir() {
  local candidates=(
    "${ANDROID_HOME:-}"
    "${ANDROID_SDK_ROOT:-}"
    "$HOME/android-sdk"
    "$HOME/Android/Sdk"
    "${PREFIX:-}/opt/android-sdk"
    "${PREFIX:-}/share/android-sdk"
  )
  for dir in "${candidates[@]}"; do
    if [ -n "$dir" ] && [ -d "$dir" ]; then
      echo "$dir"
      return 0
    fi
  done

  if [ -f local.properties ]; then
    local prop_dir
    prop_dir="$(grep -E '^sdk\.dir=' local.properties | head -n 1 | cut -d= -f2- | sed 's/\\:/:/g' | tr -d '\r' || true)"
    if [ -n "$prop_dir" ] && [ -d "$prop_dir" ]; then
      echo "$prop_dir"
      return 0
    fi
  fi

  return 1
}

install_android_sdk() {
  local sdk_dir="${ANDROID_HOME:-$HOME/android-sdk}"
  echo "==> Installing Android SDK (API $COMPILE_SDK, build-tools $BUILD_TOOLS) into $sdk_dir"

  if ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then
    echo "ERROR: Install curl (or wget) and unzip first: pkg install curl unzip"
    exit 1
  fi
  if ! command -v unzip >/dev/null 2>&1; then
    echo "ERROR: Install unzip first: pkg install unzip"
    exit 1
  fi
  if ! command -v java >/dev/null 2>&1; then
    echo "ERROR: Install OpenJDK 17 first: pkg install openjdk-17"
    exit 1
  fi

  mkdir -p "$sdk_dir/cmdline-tools"
  local tmp_zip="$sdk_dir/cmdline-tools-tmp.zip"

  if [ ! -x "$sdk_dir/cmdline-tools/latest/bin/sdkmanager" ]; then
    echo "==> Downloading Android command-line tools..."
    if command -v curl >/dev/null 2>&1; then
      curl -fL --retry 3 -o "$tmp_zip" "$CMDLINE_TOOLS_URL"
    else
      wget -O "$tmp_zip" "$CMDLINE_TOOLS_URL"
    fi
    rm -rf "$sdk_dir/cmdline-tools/cmdline-tools" "$sdk_dir/cmdline-tools/latest"
    unzip -q -o "$tmp_zip" -d "$sdk_dir/cmdline-tools"
    mv "$sdk_dir/cmdline-tools/cmdline-tools" "$sdk_dir/cmdline-tools/latest"
    rm -f "$tmp_zip"
  fi

  local sdkmanager="$sdk_dir/cmdline-tools/latest/bin/sdkmanager"
  chmod +x "$sdkmanager"

  echo "==> Accepting Android SDK licenses..."
  yes | "$sdkmanager" --sdk_root="$sdk_dir" --licenses >/dev/null 2>&1 || true

  echo "==> Installing platforms;android-$COMPILE_SDK and build-tools;$BUILD_TOOLS..."
  "$sdkmanager" --sdk_root="$sdk_dir" "platforms;android-$COMPILE_SDK" "build-tools;$BUILD_TOOLS"

  export ANDROID_HOME="$sdk_dir"
  export ANDROID_SDK_ROOT="$sdk_dir"
  echo "sdk.dir=$sdk_dir" > local.properties
  echo "==> Android SDK ready at $sdk_dir"
}

if [ "$INSTALL_SDK" -eq 1 ]; then
  install_android_sdk
fi

SDK_DIR="$(detect_sdk_dir || true)"
if [ -z "$SDK_DIR" ]; then
  echo ""
  echo "ERROR: Android SDK not found (stopping early so Gradle doesn't waste time)."
  echo ""
  echo "Fix option A — Automatic install into ~/android-sdk (recommended):"
  echo "  ./build-termux.sh --install-sdk"
  echo ""
  echo "Fix option B — Point to an existing Android SDK:"
  echo "  echo \"sdk.dir=/path/to/your/android-sdk\" > local.properties"
  echo "  export ANDROID_HOME=/path/to/your/android-sdk"
  echo ""
  exit 1
fi

export ANDROID_HOME="$SDK_DIR"
export ANDROID_SDK_ROOT="$SDK_DIR"
echo "sdk.dir=$SDK_DIR" > local.properties
echo "==> Using Android SDK at: $SDK_DIR"

# Verify required SDK platform & build-tools exist before launching Gradle
if [ ! -d "$SDK_DIR/platforms/android-$COMPILE_SDK" ] || [ ! -d "$SDK_DIR/build-tools/$BUILD_TOOLS" ]; then
  if [ -x "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ]; then
    echo "==> Installing missing SDK components (platforms;android-$COMPILE_SDK, build-tools;$BUILD_TOOLS)..."
    yes | "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_DIR" --licenses >/dev/null 2>&1 || true
    "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_DIR" "platforms;android-$COMPILE_SDK" "build-tools;$BUILD_TOOLS"
  else
    echo ""
    echo "ERROR: Android SDK at $SDK_DIR is missing platforms/android-$COMPILE_SDK or build-tools/$BUILD_TOOLS."
    echo "Run: ./build-termux.sh --install-sdk"
    echo ""
    exit 1
  fi
fi

if command -v gradle >/dev/null 2>&1; then
  GRADLE_CMD="gradle"
elif [ -x "./gradlew" ]; then
  GRADLE_CMD="./gradlew"
else
  echo "ERROR: Install gradle in Termux first: pkg install openjdk-17 gradle aapt2"
  exit 1
fi

EXTRA_ARGS="-PhoppicUrl=$HOPPIC_URL --no-daemon"
if command -v aapt2 >/dev/null 2>&1; then
  EXTRA_ARGS="$EXTRA_ARGS -Pandroid.aapt2FromMavenOverride=$(command -v aapt2)"
elif [ "$(uname -m)" = "aarch64" ]; then
  echo "WARN: Termux arm64 native aapt2 not found. If resource linking fails, run: pkg install aapt2"
fi

if [ "$BUILD_TYPE" = "release" ]; then
  $GRADLE_CMD assembleRelease $EXTRA_ARGS
  echo "==> APK ready at: app/build/outputs/apk/release/app-release-unsigned.apk"
else
  $GRADLE_CMD assembleDebug $EXTRA_ARGS
  echo "==> APK ready at: app/build/outputs/apk/debug/app-debug.apk"
fi
