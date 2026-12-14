# HopPic Native iOS App (`/ios`)

This directory contains the native SwiftUI iOS wrapper (`WKWebView`) for **HopPic**:
- Inline vertical HD video playback & charcoal (`#202124`) native styling
- Native Camera & Microphone permissions for live Upload Studio recording
- **Automatic OTA Web Sync**: polls `/api/apps/manifest` whenever the app becomes active and automatically refreshes caches when the website updates

## Build an `.ipa`
1. Open `HopPic.xcodeproj` in Xcode on macOS (or run the GitHub Actions workflow `.github/workflows/build-mobile.yml`).
2. Update `HOPPIC_BASE_URL` in `HopPic/Info.plist` to your live HopPic deployment URL.
3. Archive and export with your Apple Developer certificate, or use the unsigned `.ipa` artifact from GitHub Actions for sideloading/AltStore/TestFlight.
4. Set `HOPPIC_IOS_APP_URL` in your server environment variables to link directly to your hosted `.ipa` or TestFlight invite.
