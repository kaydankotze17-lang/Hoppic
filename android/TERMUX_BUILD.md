# Building HopPic Android APK in Termux (Zero Android Studio Needed)

Everything needed to compile HopPic (`com.hoppic.app` v1.2.0) is already included inside this `.zip` — launcher icons, fullscreen video support, offline retry screen, unmuted playback, multi-file gallery upload, OTA sync, and low-RAM Gradle settings.

## 1. Install Termux build tools
```bash
pkg update && pkg upgrade -y
pkg install openjdk-17 gradle unzip aapt2 -y
```

## 2. Extract and run the included build script
```bash
unzip hoppic-android-app.zip -d hoppic-android
cd hoppic-android
chmod +x build-termux.sh
./build-termux.sh
```

By default, the app points at the live HopPic URL. To point at a custom domain:
```bash
./build-termux.sh https://your-custom-hoppic-domain.com debug
```

## 3. Manual Gradle command (optional)
```bash
gradle assembleDebug \
  -PhoppicUrl=https://ais-pre-prug7ar4s5nsweug6fobd6-518905199253.europe-west2.run.app \
  -Pandroid.aapt2FromMavenOverride=$(command -v aapt2) \
  --no-daemon
```

## 4. Install the generated APK
```bash
termux-open app/build/outputs/apk/debug/app-debug.apk
```
