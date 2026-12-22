# Current Sprint — HisaabFlow

- **Active Phase:** Sprint 11 Complete — "Perfect Commercial SaaS" Pack
- **Live Site:** `https://hisab.creamcloud.org` (MySQL via Prisma 7.10.1 + Hostinger Node.js SSR)
- **Sprint 11 Deliverables:**
  - **MySQL Migration (`20261222170000_sprint11_commercial_saas`):** Added `IndustryTemplate.defaultModules`, `CategoryBudget`, `WorkspaceInvite`, `SalesInvoice`, and `SalesInvoiceItem`.
  - **Proportional Bulk COGS & Multi-Item Invoices:** Weighted-average proportional COGS on partial `STOCK` sales (`src/lib/units.ts`), `POST/GET /api/v1/workspaces/[id]/invoices`, `InvoiceBuilderSheet`, and `InvoicePreviewDialog` (Print/PDF + WhatsApp).
  - **Home Budgets & Member Spend:** `GET/PUT/DELETE /api/v1/workspaces/[id]/budgets`, `MonthlyBudgetsSection` (Dashboard & `/plan`), budget alerts in Smart Nudges & Morning Digest, and `memberSpending[]` breakdown in `/ledger`.
  - **1-Tap Invite Links:** `GET/POST/DELETE` workspace invites, public `/join/[token]` flow with optional auto-Custodian wallet creation, and WhatsApp invite sharing in `TeamDirectory`.
  - **Plan Limits, Template Modules & Full Backup:** Enforced `FREE`/`PRO`/`ENTERPRISE` caps (`403 PLAN_LIMIT_REACHED`), `/settings` Plan Usage bars + `GET /api/v1/workspaces/[id]/backup.json` (`PRIMARY_OWNER` only), and `/admin` `defaultModules` toggles.
