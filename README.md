# HopPic — Master Build, Cloudflare Hosting, Auth & Storage Guide

**Product:** HopPic (*"Your world. One swipe away."*)  
**Themes:** Standard **Charcoal** (`#202124` bg / `#303134` surface / `#3C4043` raised / `#E8EAED` text) default theme, **Clean White** (`#FFFFFF` / `#F8F9FA`) light theme, and **Forest** (`#131C18` / `#1C2923`) optional theme. Zero demo or AI-generated seed videos.

---

## 1. Cloudflare Hosting — Secrets & Environment Variables Checklist

Open your Cloudflare project dashboard → **Settings → Variables and Secrets** (or use `wrangler secret put`) and configure the following:

### Encrypted Secrets (Add as **Secret**, never Plaintext)

| Secret Name | What It Does | How to Get / Generate It |
| :--- | :--- | :--- |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Web Client ID for **Continue with Google** | Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client IDs |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 Client Secret (server-only, never `VITE_*`) | Same Google Cloud OAuth 2.0 Web Client page |
| `HOPPIC_SESSION_SECRET` | Signs HTTP-only session cookies (`hoppic_sid`) | Run `openssl rand -hex 32` |
| `EMAIL_PROVIDER_API_KEY` | Resend API key for real verification & password recovery emails (codes are never exposed in HTTP responses or UI) | Resend Dashboard → API Keys |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only database key when connecting Supabase PostgreSQL | Supabase Dashboard → Project Settings → API |
| `R2_ACCESS_KEY_ID` | Cloudflare R2 storage key | Cloudflare Dashboard → R2 → Manage R2 API Tokens |
| `R2_SECRET_ACCESS_KEY` | Cloudflare R2 storage secret | Same R2 API Token screen |
| `CLOUDFLARE_STREAM_API_TOKEN` | Cloudflare Stream transcoding token | Cloudflare Dashboard → My Profile → API Tokens |
| `CLOUDINARY_API_SECRET` | Optional external image/video adapter secret | Cloudinary Dashboard → Settings → API Keys |

> **Security Rule:** Never prefix secrets with `VITE_`. Anything prefixed with `VITE_` is embedded into public browser bundles.

### Plaintext Environment Variables (Safe to set as **Variable**)

| Variable Name | Value to Set | Notes |
| :--- | :--- | :--- |
| `HOPPIC_ENVIRONMENT` | `production` | Enables HTTPS-secure cookies & production behaviors |
| `APP_URL` / `HOPPIC_APP_URL` | `https://your-domain.com` | **No trailing slash.** Used to build `${APP_URL}/auth/callback` for Google Sign-In |
| `HOPPIC_FOUNDER_EMAIL` | `kaydankotze17@gmail.com` | Verified email address promoted once on the server to `founder` |
| `EMAIL_FROM_ADDRESS` | `HopPic <no-reply@your-domain.com>` | Verified sender domain configured in Resend |
| `HOPPIC_STORAGE_QUOTA_BYTES` | `1073741824` | Pool quota ceiling in bytes (`1073741824` = 1 GB) |
| `CLOUDFLARE_ACCOUNT_ID` | `<account-id>` | Cloudflare account ID for Stream/R2 |
| `R2_ACCOUNT_ID` / `R2_BUCKET_NAME` / `R2_PUBLIC_BASE_URL` | Bucket details | R2 object storage target |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Supabase project info | Public client connection info protected by RLS in `supabase/migrations/` |

---

## 2. Setting Up Real Google Sign-In & Email Verification

1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth client ID → Web application**.
2. Add your exact Authorized Redirect URIs:
   - AI Studio Dev Preview: `https://ais-dev-prug7ar4s5nsweug6fobd6-518905199253.europe-west2.run.app/auth/callback`
   - AI Studio Shared App: `https://ais-pre-prug7ar4s5nsweug6fobd6-518905199253.europe-west2.run.app/auth/callback`
   - Cloudflare Production: `https://your-domain.com/auth/callback`
   - Local Termux testing: `http://localhost:3000/auth/callback`
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `EMAIL_PROVIDER_API_KEY`, and `EMAIL_FROM_ADDRESS` in Cloudflare **Variables and Secrets** (or `.env` locally).
4. Verification and password recovery codes are **SHA-256 hashed**, expire in **15 minutes**, lock out after **5 attempts**, and are sent **exclusively via email** (never returned in API responses, URLs, or console logs).

---

## 3. Architecture Highlights

- **Upload Guard & Storage Pool (`src/shared/storage.ts`, `UploadStudioView.tsx`)**: Per-account quota enforcement, category breakdowns (`videos`, `images`, `attachments`), SHA-256 duplicate detection, 30/60/90/120+ day inactive advisories (opt-in archiving; low views never trigger automatic permanent deletion), safe avatar/banner asset replacement, and automatic cleanup queue with Founder retry.
- **Account Deletion & DM Continuity (`routes.ts`, `InboxView.tsx`)**: Scheduling deletion immediately hides profiles/videos and revokes all sessions with a 14-day cancel window. Final deletion executes a tracked asset manifest before removing records; retained DMs show `"Deleted account"` without exposing old usernames or avatars.
- **Safety, Triage Separation, Teams & Badges, HopPic Shield (`SafetyAndAdminModal.tsx`, `src/shared/security.ts`)**: 5-stage report statuses (`Submitted`, `Under Triage Review`, `Escalated to Moderation`, `Decision Made`, `Closed`, `Request more info`), independent different-reviewer appeals, strict Triage vs Moderator enforcement separation, decoupled Roles/Teams/Badges governance, and Founder **HopPic Shield** (maintenance banner, feature flags, rollback checkpoints, JSON backup export).

---

## 4. Android-Friendly Local Setup (Termux + Acode)

1. Install Node.js LTS & Git in Termux: `pkg install nodejs-lts git -y`
2. Copy `.env.example` to `.env` and fill in your Google OAuth and email provider keys.
3. Run:
   ```bash
   npm install
   npm test
   npm run lint
   npm run dev
   ```
   Open `http://localhost:3000`.
