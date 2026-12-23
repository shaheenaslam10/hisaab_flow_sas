# Current Sprint Status — Sprint 15 (Residual Security, Void-Chain & Auth Hardening)

- **Status:** Complete & converged (`19/19` Sprint 15 residual breaker checks + `3/3` Chrome authenticated media/open-redirect checks + `39/39` smoke checks).
- **Security & RBAC Fixes (Critical/High/Medium):**
  - Closed residual Cross-Tenant Mixed-ID leaks in `sellUnit` (full-cash `customerPartyId`) and `recordAssetEvent` (`amount === 0` `walletId`/`partyId`).
  - Blocked cross-tenant password takeover on `POST /members/[memberId]/reset-password` for users belonging to multiple tenants (`403 MULTI_TENANT_USER_PROTECTED`).
  - Scoped `GET /api/v1/media/[workspaceId]/[filename]` & `POST /uploads` for `CONTRIBUTOR`/`CUSTODIAN` (own uploads/work-logs only) and blocked `CONTRIBUTOR`/`CUSTODIAN` from `GET /reports/summary` & `GET /reports/export.csv`.
  - Added sliding-window rate limiting (`src/lib/rate-limit.ts` -> `429` + `Retry-After`) on `/auth/login`, `/auth/register`, and `/invites/[token]/accept`, pre-buffer APK size validation on `/admin/releases/android`, and HTTP security headers (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`) in `next.config.ts`.
- **Void-Chain & Residual PKT Fixes:**
  - `voidAndReverseTransaction` now restores `Unit` status/qty/`actualSalePrice` + synthetic COGS when voiding direct `/units/[unitId]/sell` transactions from `/ledger`.
  - Added deterministic `formatPktDateIso` & `formatPktDateCompact` (`UTC+5`) to `src/lib/pkt-time.ts` and wired into `reports.ts` (CSV), `digest.ts`, `whatsapp-share.ts`, `nudges.ts`, and `work-log-dialog.tsx` (`periodFrom`).
- **Database:** Zero schema migrations required (backward-compatible with live MySQL 5/5 migrations).
