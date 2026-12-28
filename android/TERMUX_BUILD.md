# Building HopPic Android APK in Termux (Zero Android Studio Needed)

Everything needed to compile HopPic (`com.hoppic.app` v1.2.0) is already included inside this `.zip` — launcher icons, fullscreen video support, offline retry screen, unmuted playback, multi-file gallery upload, OTA sync, and low-RAM Gradle settings.

## 1. Install Termux build tools
```bash
pkg update && pkg upgrade -y
pkg install openjdk-17 gradle curl unzip aapt2 -y
```

## 2. Extract and run the included build script (auto-installs Android SDK 35 on first run)
```bash
unzip hoppic-android-app.zip -d hoppic-android-app
cd hoppic-android-app
chmod +x build-termux.sh
./build-termux.sh --install-sdk
```

After the first run installs the Android SDK into `~/android-sdk`, future builds only need:
```bash
./build-termux.sh
```

By default, the app points at `https://hoppic.kaydankotze17.workers.dev`. To point at a custom domain:
```bash
./build-termux.sh https://your-custom-hoppic-domain.com debug
```

## 3. Manual SDK install (if you prefer doing it yourself)
```bash
mkdir -p ~/android-sdk/cmdline-tools
curl -fL -o ~/android-sdk/cmdline-tools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q ~/android-sdk/cmdline-tools.zip -d ~/android-sdk/cmdline-tools
mv ~/android-sdk/cmdline-tools/cmdline-tools ~/android-sdk/cmdline-tools/latest
rm -f ~/android-sdk/cmdline-tools.zip
yes | ~/android-sdk/cmdline-tools/latest/bin/sdkmanager --sdk_root=$HOME/android-sdk --licenses
~/android-sdk/cmdline-tools/latest/bin/sdkmanager --sdk_root=$HOME/android-sdk "platforms;android-35" "build-tools;35.0.0"
echo "sdk.dir=$HOME/android-sdk" > local.properties
```

## 4. Install the generated APK
```bash
termux-open app/build/outputs/apk/debug/app-debug.apk
```
