# HopPic Security Threat Model & Permission Matrix

## 1. Permission Matrix (Server-Enforced)

| Action | Guest | Standard | Approved Creator | Triage Junior (14-17) | Triage Member (18+) | Moderator | Founder |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Watch public/demo preview feed | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Apply for Creator Beta | No | Yes | N/A | Yes | Yes | N/A | N/A |
| Upload & Publish Videos | No | No | Yes | No | No | Yes | Yes |
| Submit Safety Reports | No | Yes | Yes | Yes | Yes | Yes | Yes |
| View Non-Sensitive Triage Queue | No | No | No | Yes | Yes | Yes | Yes |
| View Adult-Sensitive / Graphic Queue | No | No | No | **NO** | Yes | Yes | Yes |
| Approve Creators / Restrict Users | No | No | No | No | No | Yes | Yes |
| Assign Staff Roles | No | No | No | No | No | No | **YES** |
| Create/View/Revoke Hype Promo Codes | No | No | No | No | No | **NO** | **YES** |

---

## 2. Top Threat Vectors & Implemented Mitigations

1. **Client-Side Role Spoofing (`role: 'founder'` in localStorage or JSON body)**
   - **Mitigation**: Sessions store an opaque HTTP-only cookie (`hoppic_sid`) signed with HMAC-SHA256 (`HOPPIC_SESSION_SECRET`). Roles are read exclusively from the server store / database on every request. Self-promotion endpoints do not exist; only the Founder can change staff roles.
2. **Founder Email Exposure or Spoofing**
   - **Mitigation**: `HOPPIC_FOUNDER_EMAIL` is a server-only environment variable. Founder status is granted once after email verification matches `HOPPIC_FOUNDER_EMAIL`, never by frontend email checks. The founder's email is omitted from all public profile APIs.
3. **Spoofed Malware Uploads (`malware.exe` renamed to `clip.mp4`)**
   - **Mitigation**: `validateUploadSignature()` in `src/shared/security.ts` inspects the actual binary file header (magic bytes: `ftyp` for MP4, `1A 45 DF A3` for WebM, `FF D8 FF` for JPEG, `89 50 4E 47` for PNG), rejects `MZ`/`ELF`/`#!` headers, and enforces configurable size limits.
4. **Accidental Secret Leaks in Comments or DMs**
   - **Mitigation**: `scanForSecrets()` scans outgoing text before sending for Stripe, GitHub, AWS, JWT, Slack, private key, or HopPic bot tokens. It warns the user with a redacted preview and lets them edit or explicitly choose `Send Anyway`, never logging the full secret.
5. **Minor / Teen Safety Violations**
   - **Mitigation**: Age category (`teen` vs `adult`) is private-only and never displayed on profiles. Teen accounts are blocked server-side from entering `adult` (18+) groups, and Teen Junior Triage accounts cannot fetch adult-sensitive reports.
6. **Privilege Escalation by Moderators into Founder Hype Codes**
   - **Mitigation**: Both Express middleware (`requireRole(['founder'])`) and PostgreSQL RLS (`002_rls_policies.sql`) restrict `hype_promo_codes` exclusively to `founder`.
