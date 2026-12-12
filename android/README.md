# HopPic Native Android App (`/android`)

This directory contains the native Kotlin Android app project for **HopPic**, complete with:
- Charcoal (`#202124`) edge-to-edge theming and WebView video playback
- Native Android file picker support for MP4/WebM uploads and PNG/JPEG images
- Chrome Custom Tabs integration for compliant Google Sign-In

## Build a Signed `.apk`

Because this workspace runs in a lightweight Node.js Linux environment without the Android SDK or Java JDK pre-installed, build the binary `.apk` on your machine or in GitHub Actions:

1. Open the `/android` folder in **Android Studio** (or extract `hoppic-android-app.zip`).
2. In `app/build.gradle.kts`, update `HOPPIC_BASE_URL` to your deployed HopPic domain (for example `"https://hoppic.example.com"`).
3. Run:
   ```bash
   ./gradlew assembleDebug
   ```
   The compiled APK will be generated at `app/build/outputs/apk/debug/app-debug.apk`.
4. To host a direct one-tap `.apk` download inside the HopPic web app, upload your signed APK to GitHub Releases or your web host and set `HOPPIC_ANDROID_APK_URL` in your server environment variables.
