# Current Sprint Status — Sprint 14 (Adversarial "Break-It" Bug Hunt)

- **Status:** Complete & hardened (Pass 1 → Pass 2 converged: 36/36 adversarial breaker checks + 4/4 Chrome Chaos UI re-verifications + 37/37 smoke checks).
- **Security Fixes (Critical/High):**
  - Authenticated `/api/v1/media/[workspaceId]/[filename]` (`requireAuth` + `requireWorkspaceRole` + `Cache-Control: private`).
  - Closed Cross-Tenant Mixed-ID injection across `POST/PATCH /units`, `POST/PATCH /schedules`, `POST /assets`, `POST /wallets`, and `POST /parties`.
  - Blocked `CUSTODIAN` scope leaks on `GET /agreements`, `GET /work-logs`, and party-only `POST /transactions`.
- **Concurrency & Accounting Fixes (High/Medium):**
  - Added `FOR UPDATE` row locks inside `$transaction` for `POST /transactions/[txId]/approve`, `reviewWorkLog`, `acceptWorkspaceInvite`, `confirmSchedule`, and `createSalesInvoice`.
  - Fixed `serializeUnitSummary` & `reports.ts` so `COGS restored (Void ...)` never double-counts unit cost/profit; guarded duplicate `unitId` invoice void restoration & manual status flip on invoiced units.
  - Hardened `voidAndReverseTransaction` to un-settle `WorkLog`s on Settlement void, revert/block `WorkLog` approval void, and clean up linked `UnitCost` rows.
  - Excluded `CAPITAL` categories from operating P&L, excluded voided `AssetEvent` transactions from Per-Vehicle P&L, rejected >2-decimal monetary inputs (`toDecimal`), and added `src/lib/pkt-time.ts` (PKT `UTC+5` boundaries for budgets/schedules/reports).
- **Client & Mobile RTL Fixes:**
  - User-scoped offline queue (`hf_offline_queue_v1_<userId>`) + logout meta-cache wipe + synchronous double-click submit lock in `quick-add-sheet.tsx`.
  - Fixed Urdu RTL `Dialog`/`Sheet` close button overlap (`end-2`/`end-3`), added `dir="auto"` on topbar workspace name, added visible mobile `Sign Out` in `/settings`, and replaced infinite skeleton on `/units?open=<badId>` with an error card.
- **Database:** Zero schema migrations required (backward-compatible with live MySQL 5/5 migrations).
