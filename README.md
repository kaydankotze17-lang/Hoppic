# HopPic — Cloudflare Workers, Supabase, Cloudinary & Android Deployment Guide

**Product:** HopPic (*"Your world. One swipe away."*)  
**Themes:** Standard **Charcoal** (`#202124` / `#303134`) default theme, **White**, and optional **Forest** theme with customizable text sizes (`Small`, `Default`, `Large`, `Extra Large`).

---

## 1. Cloudflare Workers Production Deployment

HopPic builds as a unified **Cloudflare Workers** application (`wrangler.toml` + `src/worker.ts`):
- Built static assets (`dist/`) are served via Cloudflare Workers `[assets]` (`ASSETS` binding + SPA fallback + `no-store` cache rules for `index.html`, `sw.js`, and `manifest.webmanifest`).
- All `/api/*` and `/auth/callback` requests run inside `src/worker.ts` using Web Standard `Request`/`Response`, Supabase PostgREST (`supabase/migrations/003_production_worker_sync.sql`), and Cloudinary Free Tier.
- Node.js local/preview runs (`npm run dev` via `server.ts`) share the exact same `src/server/webApi.ts` router.

### Build & Deploy Commands
```bash
npm install
npm run lint
npm test
npm run build
npx wrangler deploy
```

---

## 2. Cloudflare Workers — Encrypted Secrets & Environment Variables

### Encrypted Secrets (`npx wrangler secret put <NAME>`)
Set these **ONLY as Secrets** in Cloudflare Workers (Dashboard → Workers & Pages → *hoppic* → Settings → Variables and Secrets, or `wrangler secret put`):

| Secret Name | What It Does | How to Get / Generate It |
| :--- | :--- | :--- |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Web Client ID for **Continue with Google** | Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client IDs |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 Client Secret (server-only, never `VITE_*`) | Same Google Cloud OAuth 2.0 Web Client page |
| `HOPPIC_SESSION_SECRET` | Signs HTTP-only session cookies (`hoppic_sid`) & cross-isolate OAuth state cookies | Run `openssl rand -hex 32` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase key used by `src/worker.ts` for `hoppic_platform_state` & Storage | Supabase Dashboard → Project Settings → API |
| `EMAIL_PROVIDER_API_KEY` | Resend API key for real verification & password recovery emails | Resend Dashboard → API Keys |
| `CLOUDINARY_API_SECRET` | Cardless Cloudinary upload/destroy signature secret | Cloudinary Dashboard → Settings → API Keys |

> **Security Rule:** Never prefix server secrets with `VITE_`. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are safe for client use, and `SUPABASE_SERVICE_ROLE_KEY` / `CLOUDINARY_API_SECRET` / `GOOGLE_CLIENT_SECRET` stay strictly server-side.

### Plaintext Environment Variables (`wrangler.toml` `[vars]` or Worker Variables)

| Variable Name | Value to Set | Notes |
| :--- | :--- | :--- |
| `HOPPIC_ENVIRONMENT` | `production` | Enables HTTPS-secure cookies & production behaviors |
| `APP_URL` / `HOPPIC_APP_URL` | `https://your-worker.workers.dev` | **No trailing slash.** Used to build `${APP_URL}/auth/callback` for Google Sign-In |
| `HOPPIC_FOUNDER_EMAIL` | `kaydankotze17@gmail.com` | Verified email address promoted once on the server to `founder` |
| `EMAIL_FROM_ADDRESS` | `HopPic <no-reply@your-domain.com>` | Verified sender domain configured in Resend |
| `HOPPIC_STORAGE_QUOTA_BYTES` | `1073741824` | Pool quota ceiling in bytes (`1073741824` = 1 GB) |
| `HOPPIC_ANDROID_APK_URL` | `https://.../hoppic.apk` | Optional direct `.apk` download link once compiled and hosted |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Supabase project URL & anon key | Protected by Row-Level Security in `supabase/migrations/` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` | Cloudinary Free Tier identifiers | Pairs with secret `CLOUDINARY_API_SECRET` |

---

## 3. Cardless Database & Media Storage Setup (Supabase + Cloudinary)

Cloudflare R2 and Cloudflare Stream are **intentionally excluded** because they require a credit card on file.

1. **Supabase Setup (Free Tier)**:
   - Run the SQL migrations in order inside the Supabase SQL Editor:
     - `supabase/migrations/001_initial_hoppic_schema.sql`
     - `supabase/migrations/002_storage_lifecycle_and_policies.sql`
     - `supabase/migrations/003_production_worker_sync.sql` *(creates RLS-locked `hoppic_platform_state` table for edge Worker persistence)*
   - Create a public Storage bucket named `hoppic-media` (used as fallback if Cloudinary is not set).
2. **Cloudinary Setup (Free Tier)**:
   - Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and secret `CLOUDINARY_API_SECRET`.
   - Uploaded videos & images are automatically delivered with `f_auto,q_auto:good` mobile optimization.

---

## 4. Native Android App & APK Build Guide

1. **Instant Android App (PWA)**: Open HopPic in Chrome on Android and tap the in-app **"Try the HopPic Android App"** prompt (or Chrome menu → *Install app*).
2. **Native Kotlin Android Studio Project (`/android/`)**: Included under `/android/` and downloadable from `/downloads/hoppic-android-app.zip`.
   - Open `/android` in **Android Studio** (or build via `./gradlew assembleDebug` with JDK 17 + Android SDK).
   - Point `BASE_URL` in `MainActivity.kt` to your deployed Cloudflare Worker URL, host the `.apk`, and set `HOPPIC_ANDROID_APK_URL`.

---

## 5. Setting Up Real Google Sign-In & Email Verification

1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth client ID → Web application**.
2. Add your exact Authorized Redirect URI: `${APP_URL}/auth/callback` (e.g. `https://hoppic.<your-subdomain>.workers.dev/auth/callback`).
3. Store `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `HOPPIC_SESSION_SECRET`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM_ADDRESS` as Secrets/Vars on your Cloudflare Worker.

---

## 6. Local Development

1. Copy `.env.example` to `.env`.
2. Run:
   ```bash
   npm install
   npm test
   npm run lint
   npm run dev
   ```
   Open `http://localhost:3000`.
