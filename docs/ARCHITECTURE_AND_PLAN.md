# HopPic Architecture, Provider Limits & Design Overview

## 1. System Architecture Diagram

```text
+-------------------------------------------------------------------+
|  ANDROID APP / BROWSER (React + TypeScript + Tailwind CSS + PWA)  |
|  - Charcoal (Default), White, and Forest Themes + Custom Text Size|
|  - Full-Screen 9:16 Vertical Player (Zero Center Clutter)         |
|  - Custom Combobox & Switch Controls + Android App Invite Popup   |
+---------------------------------+---------------------------------+
                                  | HTTPS + HTTP-Only Signed Cookie
                                  v
+-------------------------------------------------------------------+
|  SERVER API LAYER (Express `server.ts`)                           |
|  - Google OAuth 2.0 + Hashed Email Codes + 2FA TOTP               |
|  - Founder Bootstrap (`process.env.HOPPIC_FOUNDER_EMAIL` ONLY)     |
|  - Creator Approval Gate & Role Separation (403 on unauthorized)  |
|  - File Signature Validation + Per-Account Storage Quotas         |
+----------------+----------------------------------+---------------+
                 |                                  |
                 v                                  v
+---------------------------------+  +------------------------------+
|  DATA & AUTH TARGET             |  |  CARDLESS MEDIA STORAGE      |
|  - Local: JSON Store + Uploads  |  |  - Local: `/public/uploads`  |
|  - Prod: Supabase PostgreSQL    |  |  - Free Tier: Supabase       |
|    with Row-Level Security      |  |  - Free Tier: Cloudinary     |
|    (`supabase/migrations/`)     |  |  - Firebase / HTTPS Assets   |
+---------------------------------+  +------------------------------+
```

---

## 2. Project Folder Structure

- `/` — Root configuration (`package.json`, `.env.example`, `vite.config.ts`, `tsconfig.json`, `README.md`, `server.ts`).
- `/android/` — Complete native Kotlin Android project (`MainActivity.kt`, manifest, launcher icons, Gradle wrapper config) packaged at `/public/downloads/hoppic-android-app.zip`.
- `/src/shared/` — Pure domain types (`types.ts`), security & upload signature validation (`security.ts`), storage quota logic (`storage.ts`), and automated unit tests (`security.test.ts`).
- `/src/server/` — Express backend modules: persistent store (`store.ts`), crypto/auth/TOTP (`auth.ts`), API routes (`routes.ts`), email delivery (`email.ts`).
- `/src/components/` — Focused UI modules:
  - `VideoFeedView.tsx` — Full-screen vertical player + edge controls + comments drawer + `?video=` deep link support.
  - `FriendsGroupsView.tsx` — Communities discovery, teen vs 18+ private checks, events, and Hype levels.
  - `UploadStudioView.tsx` — Creator upload workspace, trim/overlay controls, and storage breakdown.
  - `InboxView.tsx` — Official Trust & Safety notices + Direct Messages + Requests.
  - `ProfileView.tsx` — Custom themes, typography & custom text sizes, blocked/muted account manager, security & 2FA, deletion.
  - `SafetyAndAdminModal.tsx` — Safety Centre, Triage/Moderation/Founder Console, and Community Guidelines.
  - `AndroidAppPopup.tsx` — Dismissible Android app invite popup + install/package modal.
- `/supabase/migrations/` — Production-ready PostgreSQL schema & Row-Level Security policies.

---

## 3. Cardless Storage & Provider Limits

Cloudflare R2 and Cloudflare Stream are intentionally omitted from HopPic because activating them requires a credit card. All supported media providers work card-free:

| Provider | Role | Cardless Free Tier | Notes |
| :--- | :--- | :--- | :--- |
| **Local Server Storage** | Dev & Self-Hosted Media | Built-in (`/public/uploads`) | Works immediately with configurable storage quotas. |
| **Supabase** | Auth + PostgreSQL + Storage | 500 MB DB / 1 GB Storage | No credit card required; RLS policies in `supabase/migrations/`. |
| **Cloudinary** | External Video & Image CDN | 25 Credits/mo Free Tier | Cardless alternative CDN via `CLOUDINARY_*` keys. |
| **Firebase Storage** | Optional Bucket Storage | Spark Free Plan | Works alongside Firebase without billing setup. |

---

## 4. Safety & Privacy Guarantees

1. **Private Age Safety**: Uses server-side `age_category` eligibility (`teen` vs `adult`) without ever displaying ages or age tags publicly.
2. **Triage Separation**: Junior triage reviewers (14–17) are blocked on the server from viewing 18+ or sensitive queues, and triage reviewers cannot issue bans or approve creators.
3. **Deleted Account Continuity**: Scheduling deletion hides profiles and videos immediately with a 14-day recovery window and scrubs retained chat displays neutrally to `"Deleted account"`.
