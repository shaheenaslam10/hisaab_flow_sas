# Current Sprint — HisaabFlow

- **Active Phase:** Sprint 13 Complete — Zero-AI Clean Mode, Fleet P&L, Itemized Hybrid Partnerships & Reversal Safety
- **Live Site:** `https://hisab.creamcloud.org` (MySQL via Prisma 7.10.1 + Hostinger Node.js SSR)
- **AI Status:** Paused cleanly behind `ENABLE_AI=false` (`src/lib/features.ts`); `/api/v1/ai/draft` & `/api/v1/workspaces/[id]/ai/draft` return `503 FEATURE_DISABLED`, AI UI hidden, manual photo uploads & rule-based Smart Nudges remain fully active.
- **Sprint 13 Deliverables:**
  - **Additive MySQL Migration (`20261223100000_sprint13_fleet_hybrid_void`):** Added `Agreement.assetLeaseId`, `Agreement.rentComponent`, `Agreement.extraFixedComponent`, and `SalesInvoice.status` / `voidedAt` / `voidReason`.
  - **Per-Vehicle Fleet P&L:** Linked `FLEET_DRIVER` agreements to `VEHICLE` assets and added live Driver Income − Repairs = Net Vehicle Profit card in `AssetDetailSheet`.
  - **Itemized Hybrid Partnerships:** Separate Rent + Extra Fixed + % Profit lines across `AgreementsHub`, `SettlementDialog`, and EN/UR WhatsApp slips + 1-tap **Pull Period Net Profit** in `WorkLogDialog`.
  - **Atomic Reversal Safety:** `POST /api/v1/workspaces/[id]/invoices/[invoiceId]/void` restores stock/COGS/unit status/wallets/udhaar (blocking double-void & direct ledger void drift), and cross-workspace transfer void atomically reverses both paired workspaces with dual-permission enforcement.
  - **Cross-Space Attention Badges:** Added Coral **Needs Attention** count badges to `/spaces` header and mobile/desktop workspace switcher.
