# HopPic — Master Build & Android-Friendly Developer Guide

**Product:** HopPic (HopPic Flow — *"Your world. One swipe away."*)  
**Current Status:** Phase 1 Foundations & Phase 2 Creator-Only Beta (`IMPLEMENTED` locally with Express + React; Phase 4/5 Feeds & Groups available as an explicitly labelled **Demo Preview**).

---

## 1. What HopPic Is (and Honest Current Status)

HopPic is a mobile-first short-form video social platform with creator communities, built around a restrained **Forest** design system (`#101411` canvas, `#202920` surfaces, `#B8F36B` lime accent) and an unobstructed full-screen vertical video player.

| Area | Status | Notes |
| :--- | :--- | :--- |
| Forest Theme, Typography Studio & Responsive Layout | **IMPLEMENTED** | Works on mobile (`390px`) and desktop (`1440px`). |
| Auth, Verified Email Flow, 2FA (TOTP), Sessions | **IMPLEMENTED** | Server-side scrypt password hashing + HTTP-only cookies. |
| Server-Side Founder Bootstrap (`HOPPIC_FOUNDER_EMAIL`) | **IMPLEMENTED** | Grants Founder role once after verified email check. |
| Creator-Only Beta Gate & Application Approval | **IMPLEMENTED** | Non-creators cannot upload until approved by Founder/Mod. |
| Upload Guard & Simple Mobile Trim/Overlay Editor | **IMPLEMENTED** | Checks MP4/WebM magic bytes; non-destructive trim & overlay. |
| Full-Screen Native `<video>` Player & Conversation | **IMPLEMENTED** | Zero center clutter; threaded replies, Creator Picks, no GIFs. |
| Secret Send Warning | **IMPLEMENTED** | Warns before posting API keys/tokens; never logs full secrets. |
| Safety Centre, Triage Queue & Founder Promo Codes | **IMPLEMENTED** | Enforces Teen Triage restrictions & Founder-only Hype codes. |
| Supabase PostgreSQL + Cloudflare R2/Stream | **APPROVED / PLANNED** | SQL migrations included in `supabase/migrations/`; requires owner accounts. |
| End-to-End Encryption (E2EE) & Native Android/iOS | **APPROVED / PLANNED** | Honest transport-encryption notice shown until audited protocol is built. |

---

## 2. Android-Friendly Setup (Termux + Acode + GitHub)

You can inspect, edit, test, and push code directly from an Android phone using **Termux** and **Acode**:

1. **Install packages in Termux:**
   ```bash
   pkg update && pkg upgrade -y
   pkg install nodejs-lts git -y
   ```
2. **Clone your repository and enter it:**
   ```bash
   git clone https://github.com/YOUR_USERNAME/hoppic.git
   cd hoppic
   ```
3. **Create your local `.env` file (never commit `.env`!):**
   ```bash
   cp .env.example .env
   ```
   Open `.env` in **Acode** or `nano .env` and verify `HOPPIC_FOUNDER_EMAIL=kaydankotze17@gmail.com`.
4. **Install dependencies and run tests:**
   ```bash
   npm install
   npm test
   npm run lint
   ```
5. **Start the full-stack server locally on port 3000:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your Android browser (Chrome / Brave).

### Tasks That Require a Desktop Developer (Honest Boundary)
While routine React/TypeScript edits and Termux testing work well on Android, **production Cloudflare Stream transcoding setup, independent security penetration testing, PostgreSQL backup-restore drills, and native Kotlin/Swift builds** should be done with a desktop computer or qualified developer.

---

## 3. Project Folder Tree & File Purposes

- `server.ts` — Main Express server entry point; attaches Vite in development and serves `dist/` in production.
- `src/server/auth.ts` — Password hashing (`crypto.scryptSync`), signed HTTP-only cookies, and real RFC-6238 TOTP 2FA verification.
- `src/server/store.ts` — Local persistent JSON datastore (`server/data/db.json`) with seeded explicitly-labelled demo content and Founder bootstrap helper.
- `src/server/routes.ts` — All authenticated REST API endpoints (`/api/auth/*`, `/api/videos/*`, `/api/comments/*`, `/api/groups/*`, `/api/safety/*`, `/api/admin/*`).
- `src/shared/types.ts` — Shared TypeScript interfaces used by both server and React UI.
- `src/shared/security.ts` — Pure security logic: `scanForSecrets`, `validateUploadSignature`, `canAccessGroupAgeCategory`, `canTriageQueueItem`, `canManageFounderPromos`.
- `src/shared/security.test.ts` — Automated unit tests (`npm test`).
- `supabase/migrations/` — Production PostgreSQL schema & Row-Level Security (RLS) policies.

---

## 4. How to Upload & Test a Video

1. Sign in or register an account (or use the clearly labelled **Demo Quick-Switch** in the Sign-In modal during local testing).
2. If you sign up with a standard account, open **Upload (+)** to see the **Creator-Only Beta Gate**, submit a creator application, then sign in as the **Founder** (`kaydankotze17@gmail.com` bootstrapped via `HOPPIC_FOUNDER_EMAIL`) and approve the application inside **Profile → Admin & Founder Console**.
3. Open **Upload (+)** as an approved creator, choose a real `.mp4` or `.webm` video file, adjust trim start/end, add an optional text overlay, and click **Publish Video**.
4. **Upload Guard** verifies the file's real magic bytes on the server and saves it to `/public/uploads/` so it plays immediately in the native feed.

---

## 5. Rollback & Troubleshooting

- **Database Migration Rollback:** Always take a Supabase snapshot before applying `001_hoppic_schema.sql` or `002_rls_policies.sql`. To revert a local test database, stop the server and remove `server/data/db.json` (it recreates cleanly on next boot).
- **Port 3000 Already In Use:** Run `pkill -f tsx` in Termux or change the port check, then run `npm run dev`.
- **Upload Blocked by Upload Guard:** Ensure the file is a genuine `.mp4` (`ftyp` header) or `.webm` video; renaming a `.txt` or `.jpg` to `.mp4` is intentionally rejected.

---

## 6. Beginner Glossary

- **Environment Variable (`.env`)**: Secret or environment-specific setting loaded outside source code so keys never leak to GitHub.
- **Row-Level Security (RLS)**: Database rules inside PostgreSQL that decide which user can read or edit each row.
- **HTTP-Only Cookie**: A login cookie that JavaScript in the browser cannot read, protecting sessions from XSS attacks.
- **Magic Bytes**: The first few bytes inside a file that prove its real format (e.g., MP4 vs executable) regardless of filename.
- **Founder Bootstrap**: Server-side check that promotes `HOPPIC_FOUNDER_EMAIL` to Founder *only* after verified authentication.
