# HopPic Architecture, Audit, Provider Limits & Implementation Plan

## 1. System Architecture Diagram

```text
+-------------------------------------------------------------------+
|  ANDROID / DESKTOP BROWSER (React + TypeScript + Tailwind CSS)    |
|  - Forest Theme Engine (#101411 / #202920 / #B8F36B)              |
|  - Full-Screen 9:16 Native <video> Player (Zero Center Clutter)   |
|  - Secret Send Warning (Client Pre-Check + Confirm Modal)         |
+---------------------------------+---------------------------------+
                                  | HTTPS + HTTP-Only Signed Cookie
                                  v
+-------------------------------------------------------------------+
|  SERVER API LAYER (Express `server.ts` in Dev / Worker in Prod)   |
|  - Auth & Session Manager (scrypt hashes, 2FA TOTP, Logout All)   |
|  - Founder Bootstrap (`process.env.HOPPIC_FOUNDER_EMAIL` ONLY)     |
|  - Creator-Only Beta Gate & Role Enforcement (403 on unauthorized)|
|  - Upload Guard (Magic-Byte Inspection + Configurable Quotas)     |
|  - Founder-Only Hype Promo Engine & Immutable Audit Trail         |
+----------------+----------------------------------+---------------+
                 |                                  |
                 v                                  v
+---------------------------------+  +------------------------------+
|  DATA & AUTH TARGET             |  |  MEDIA STORAGE TARGET        |
|  - Local: JSON Store + Uploads  |  |  - Local: `/public/uploads`  |
|  - Prod: Supabase PostgreSQL    |  |  - Prod: Cloudflare R2 (Img) |
|    with Row-Level Security      |  |  - Prod: Cloudflare Stream   |
|    (`supabase/migrations/`)     |  |  - Playbook: Workspace Only  |
+---------------------------------+  +------------------------------+
```

---

## 2. Project Folder Structure

- `/` — Root configuration (`package.json`, `.env.example`, `vite.config.ts`, `tsconfig.json`, `README.md`, `server.ts`).
- `/src/shared/` — Pure domain types (`types.ts`), security & Upload Guard rules (`security.ts`), and automated unit tests (`security.test.ts`).
- `/src/server/` — Express backend modules: persistent store (`store.ts`), crypto/auth/TOTP (`auth.ts`), API routes (`routes.ts`).
- `/src/components/` — Focused UI modules:
  - `VideoFeedView.tsx` — Full-screen vertical player + edge overlays + Conversation drawer + Share/Report modals.
  - `FriendsGroupsView.tsx` — Following creators + Communities (Social Grid, Teen vs Adult 18+ checks, Events, Hype).
  - `UploadStudioView.tsx` — Creator-only beta access gate + Simple mobile-friendly trim/overlay editor + Creator Analytics.
  - `InboxView.tsx` — Official Trust & Safety system card + Direct Messages + Requests + Secret Send Warning.
  - `ProfileView.tsx` — Custom banner, Theme & Typography Studio, Video grid, Saved collections, Security/2FA/Deletion.
  - `SafetyAndAdminModal.tsx` — Safety Centre + Admin/Founder Console + Live Feature Status Ledger.
- `/supabase/migrations/` — Production-ready PostgreSQL schema & Row-Level Security policies.
- `/docs/` — Architecture, Threat Model, Provider Validation, and Android Termux Setup Guides.

---

## 3. Technical Conflicts & Honest Limitations

1. **Supabase / Cloudflare External Services**: This workspace does not include your personal Supabase, Cloudflare R2, Cloudflare Stream, or Playbook accounts. Therefore, the app runs today against a real local Express backend (`server.ts`) and local disk persistence (`server/data/`), while shipping complete Supabase SQL migrations (`supabase/migrations/`) and `.env.example` templates ready for your accounts.
2. **End-to-End Encryption (E2EE)**: Per Section 6, HopPic **must not** display a fake E2EE lock. Standard HTTPS/TLS transport encryption is active; true Signal/MLS-style E2EE is clearly marked `APPROVED / PLANNED` pending protocol review.
3. **Browser Video Transcoding on Android**: Heavy FFmpeg video transcoding cannot run inside an Android phone browser reliably. In this beta, Upload Guard validates real `.mp4`/`.webm` files and saves trim/text-overlay metadata non-destructively for native playback; server-side adaptive HLS transcoding is scheduled for Cloudflare Stream integration.
4. **Adult vs Teen Verification**: Never asks minors for improvised video recordings. Uses private server-side `age_category` eligibility (`teen` vs `adult`) without ever showing exact age or age tags publicly.

---

## 4. Provider Cost & Limit Validation Report (To Verify Before Production)

| Provider | Role | Discussed Free Tier | Real Operational Constraint to Verify |
| :--- | :--- | :--- | :--- |
| **Supabase** | Auth + PostgreSQL + Avatars | 500 MB DB / 1 GB Storage | Free tier pauses after inactivity; upgrade to Pro ($25/mo) before Creator Beta scales. Never store videos in Postgres. |
| **Cloudflare R2** | Thumbnails, Banners, Avatars | 10 GB-month storage | Verify Class A/B operation pricing and configure lifecycle rules so deleted media does not linger. |
| **Cloudflare Stream** | Video Ingest & HLS Streaming | **Paid usage-based** (no permanent free tier) | Billed per 1,000 minutes stored & 1,000 minutes delivered. Enforce max duration & per-creator upload caps before launch. |
| **Playbook** | Asset/Curation Workspace | Discussed 100 GB workspace | **Not a public CDN or streaming host.** Verify current commercial/API/hotlinking terms before linking any production media. |
| **Cloudflare Pages** | Frontend Static Hosting | Generous free bandwidth | Static frontend only; privileged Express/API routes require Cloudflare Workers or a Node host (Render/Fly.io/Railway). |

---

## 5. Phased Implementation Checklist & Live Status Ledger

- **Phase 0 (Readiness)**: `IMPLEMENTED` (Docs, Schema, Threat Model, `.env.example`) — External accounts pending owner creation.
- **Phase 1 (Foundations)**: `IMPLEMENTED` & `TESTED` (Forest Theme, Auth, Email Verification flow, 2FA TOTP, Sessions/Logout All, Founder Server Bootstrap, Creator Beta Gate, Upload Guard, Secret Send Warning, Safety Centre, Audit Logs).
- **Phase 2 (Creator-Only Beta)**: `IMPLEMENTED` & `TESTED` (Upload workflow, Mobile Trim & Overlay Editor, Creator Dashboard & Real Analytics, Edit/Unpublish/Delete).
- **Phase 3 (Social Foundations)**: `IMPLEMENTED` (Following, Likes, Reposts, Saves, Conversation Comments + Creator Picks up to 3, Profiles & Theme Studio).
- **Phase 4 & 5 (Viewer Beta & Communities Preview)**: `IMPLEMENTED AS LABELED DEMO PREVIEW` (Full-screen vertical feed with curated local demo videos, Groups Social Grid, Teen/Adult 18+ private checks, Hype & Founder-only Promo Codes, Inbox + Official Trust & Safety card).
- **Phase 6 & 7 (E2EE, Native Apps, Bot Runtime Hosting, Payments)**: `APPROVED / PLANNED` (Payments intentionally omitted until 100K CCU target & guardian/legal readiness).

---

## 6. Credentials & Accounts the Owner Must Create

1. **GitHub** (private repository for source control)
2. **Supabase** (PostgreSQL database + Auth project -> `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
3. **Cloudflare** (Pages, R2 Bucket, and Cloudflare Stream -> `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_STREAM_API_TOKEN`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`)
4. **Transactional Email Provider** (e.g., Resend or Postmark -> `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM_ADDRESS`)
5. **Domain & DNS** (with HTTPS enabled via Cloudflare)

*(Note: Because the founder is a minor, financial/billing accounts for paid tiers must be set up with appropriate parent/guardian involvement.)*
