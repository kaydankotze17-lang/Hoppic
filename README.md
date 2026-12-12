# HopPic — Hosting, Authentication, Android App & Storage Guide

**Product:** HopPic (*"Your world. One swipe away."*)  
**Themes:** Standard **Charcoal** (`#202124` / `#303134`) default theme, **White**, and optional **Forest** theme with customizable text sizes (`Small`, `Default`, `Large`, `Extra Large`).

---

## 1. Web Hosting — Secrets & Environment Variables Checklist

If deploying the web frontend on Cloudflare Pages (web hosting does not require Cloudflare storage) or running the full Node.js backend, configure the following variables:

### Encrypted Secrets (Set as **Secret**, never Plaintext)

| Secret Name | What It Does | How to Get / Generate It |
| :--- | :--- | :--- |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Web Client ID for **Continue with Google** | Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client IDs |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 Client Secret (server-only, never `VITE_*`) | Same Google Cloud OAuth 2.0 Web Client page |
| `HOPPIC_SESSION_SECRET` | Signs HTTP-only session cookies (`hoppic_sid`) | Run `openssl rand -hex 32` |
| `EMAIL_PROVIDER_API_KEY` | Resend API key for real verification & password recovery emails | Resend Dashboard → API Keys |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only database/storage key when connecting Supabase | Supabase Dashboard → Project Settings → API |
| `CLOUDINARY_API_SECRET` | Optional cardless media storage adapter secret | Cloudinary Dashboard → Settings → API Keys |

> **Security Rule:** Never prefix secrets with `VITE_`. Anything prefixed with `VITE_` is embedded into public browser bundles.

### Plaintext Environment Variables

| Variable Name | Value to Set | Notes |
| :--- | :--- | :--- |
| `HOPPIC_ENVIRONMENT` | `production` | Enables HTTPS-secure cookies & production behaviors |
| `APP_URL` / `HOPPIC_APP_URL` | `https://your-domain.com` | **No trailing slash.** Used to build `${APP_URL}/auth/callback` for Google Sign-In |
| `HOPPIC_FOUNDER_EMAIL` | `kaydankotze17@gmail.com` | Verified email address promoted once on the server to `founder` |
| `EMAIL_FROM_ADDRESS` | `HopPic <no-reply@your-domain.com>` | Verified sender domain configured in Resend |
| `HOPPIC_STORAGE_QUOTA_BYTES` | `1073741824` | Pool quota ceiling in bytes (`1073741824` = 1 GB) |
| `HOPPIC_ANDROID_APK_URL` | `https://.../hoppic.apk` | Optional direct `.apk` download link once compiled and hosted |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Supabase project info | Protected by Row-Level Security in `supabase/migrations/` |

---

## 2. Cardless Media Storage (No Credit Card Required)

Cloudflare R2 and Cloudflare Stream have been **removed** from HopPic storage because activating them requires a credit card. Instead, HopPic supports cardless storage options out of the box:

- **Built-in Local Storage (`/public/uploads`)**: Works immediately for uploads, avatars, and banners without external billing.
- **Supabase Storage (Free Tier)**: 1 GB storage + 500 MB PostgreSQL database without a credit card.
- **Cloudinary (Free Tier)**: Card-free media hosting via `CLOUDINARY_*` environment variables.
- **Firebase Storage / External HTTPS Assets**: Supported in `StorageProviderId`.

---

## 3. Native Android App & APK Build Guide

HopPic provides two ways to run on Android:

1. **Instant Android App (PWA)**: Open HopPic in Chrome on Android and use the in-app **"Try the HopPic Android App"** prompt (or Chrome menu → *Install app*) for a full-screen standalone app with offline caching.
2. **Native Kotlin Android Studio Project (`/android/`)**: A complete Kotlin WebView/Chrome Custom Tabs Android wrapper is included under `/android/` (and downloadable from the web app via `/downloads/hoppic-android-app.zip`).
   - Open `/android` in **Android Studio** (or build via `./gradlew assembleDebug` where JDK 17 + Android SDK are installed).
   - Replace `BuildConfig` / `BASE_URL` in `MainActivity.kt` with your live HopPic server URL before building a release `.apk`.
   - Host the compiled `.apk` (for example on GitHub Releases) and set `HOPPIC_ANDROID_APK_URL` so the in-app popup offers a direct one-tap `.apk` download.

---

## 4. Setting Up Real Google Sign-In & Email Verification

1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth client ID → Web application**.
2. Add your exact Authorized Redirect URIs (`${APP_URL}/auth/callback`).
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM_ADDRESS` in your server environment.

---

## 5. Local Setup (Desktop or Termux + Acode)

1. Install Node.js LTS & Git (`pkg install nodejs-lts git -y` in Termux).
2. Copy `.env.example` to `.env`.
3. Run:
   ```bash
   npm install
   npm test
   npm run lint
   npm run dev
   ```
   Open `http://localhost:3000`.
