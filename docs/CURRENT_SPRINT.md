# Current Sprint — HisaabFlow

- **Active Phase:** 100% Bilingual (EN + Urdu RTL) Coverage Complete (Post-Sprint 9 Polish)
- **Sprint 0–9:** Full Neo-Bento multi-tenant Business & Home OS (Prisma 7 + PostgreSQL, Auth/RBAC/Audit, Double-Entry Ledger, Units/QR Stickers, Agreements/Settlements, Schedules/Assets/Smart Fill, Super Admin/Templates/Offline Queue, Khatta + WhatsApp/PDF, Cross-Workspace Transfers, P&L/CSV, R2/S3 + Persistent Media, Daily Digest, Public Landing Page, Android APK Hosting & Hostinger Deployment Pack).
- **Bilingual EN / Urdu RTL Completion:**
  - Expanded `src/lib/i18n.ts` with 100% 1-to-1 EN/UR key parity + localized enum label helpers (roles, wallet/party/unit/agreement/schedule/asset/tx labels) while keeping English (`en`) as default and PKR figures LTR-isolated (`dir="ltr"` + `tabular-nums`).
  - Wired `useLanguage()` across all remaining user screens & modals: Auth (`/login`, `/register` + top bar `EN / اردو` toggle), `/download`, Quick Add (`Smart Fill`, Cross-Workspace Transfer, Split Wallets), Workspace/Template/Wallet dialogs, Offline Sync Banner, Home Dashboard, Contributor Portal & Work Log modal, Units Hub/New/Detail/QR, People Hub/Parties/Team/Agreements/Settlement, and Plan & Assets Hub/Detail.
  - Fixed signed-out `hf_locale` persistence across hard navigations in `src/components/shell/language-context.tsx`.
- **Verification:** `smoke-check.ts` (22/22 incl. EN/UR parity), `npm run lint`, `npm run build` (68 routes, 0 errors/warnings), and live mobile (`390x844`) Urdu RTL Chrome QA across `/login`, `/register`, `/download`, Father (`/`, `+ Quick Add`, `/units`, `/people`, `/plan`), and Ustad Rafiq (Contributor Portal) — all PASS with `0px` overflow & 0 app errors.
