# PROJECT: HisaabFlow (Working Title) — Universal Multi-Tenant Business, Ledger & Home SaaS

## 1. Mission & Scope
A multi-tenant SaaS (Web + Android via Capacitor from one codebase) uniting multi-person businesses, partnerships, labor/fleet settlements, inventory costing, and household/personal expenses under one login.
- **Universal Core, Niche Templates:** Never hardcode niche database tables (e.g., no `polish_workers` or `rickshaws` tables). Model universal primitives and ship **Industry Templates** (`FURNITURE_SHOP`, `HOME_HOUSEHOLD`, `RETAIL_GENERAL`, `WORKSHOP_FLEET`) that pre-seed labels, categories, and workflows.
- **Platform Owner:** The user is the `SUPER_ADMIN` of the entire SaaS.

## 2. Core Architectural Primitives (Strict Domain Model)
1. **Tenants & Workspaces:** 1 User belongs to N Workspaces (`BUSINESS`, `BRANCH`, `GODOWN`, `HOME`, `PERSONAL`) with instant 1-tap workspace switching.
2. **Custodian Wallets & Double-Entry Ledger:**
   - Every cash handler or financial account (Primary Owner Cash, Co-Owner Cash, Family Member Bank/JazzCash, Shop Till, Worker Kharcha Account) is a `Wallet`.
   - Every `Transaction` moves money from `from_account` -> `to_account` (Wallet, Party, Category, or Unit).
   - Supports **Split Receipts & Split Costs** (e.g., Owner A receives advance, Owner B receives balance; Owner A pays polish, Owner B pays fittings).
   - Automatically calculates exact live **Pending Give / Take** across owners, family custodians, suppliers, workers, drivers, and customers.
3. **Cost-Accumulating Units (`units`):**
   - Tracks inventory items, manufactured pieces (consuming godown raw materials like wood/nails), brokered/pass-through bookings (e.g., customer buys mattress sourced from another shop -> auto-creates supplier payable), and fixed assets/leases.
   - **Layered Costs (`unit_costs`):** Unlimited tagged costs per unit (purchase, repair, polish, mirror, fittings/locks, transport) + attached photos/receipts.
   - **Leases & Capital Assets (`ASSET_LEASE`):** Tracks one-time deposits (`pagri`), recurring rent, transfer/renewal fees (`thekedar` change), periodic structural maintenance (flex/bamboo every 1–2 yrs), and fleet vehicles (rickshaws/vans).
4. **Parties, Labor & Profit-Split Agreements (`agreements`):**
   - **Suppliers / Agencies:** Credit purchases (office furniture, foam/mattress agencies) with aging payables.
   - **Partnerships:** Per-unit % profit split OR branch-level split (e.g., partner pays rent + fixed fee + 50% profit on shop/section).
   - **Workers (3 Modes):** In-house staff (daily `kharcha` + piece/wage pay), external on-demand teams (per-job pay, no kharcha), associated off-site teams (daily `kharcha` + weekly/monthly work settlement).
   - **Fleet Drivers:** Fixed daily/monthly fee OR % net profit split per vehicle.
5. **Flexible Recurring Schedules & Smart Estimates (`schedules`):**
   - Handles daily/weekly/monthly/yearly household & shop needs (wife daily allowance, monthly/daily rashan, pampers, weekly milk, animal/hen feed, yearly wheat/rice, rent, periodic upkeep).
   - **Lazy-Friendly:** Supports estimated defaults + 1-tap confirm/edit nudges when a user skips daily logging.
6. **Approval Queue & Auditability:**
   - Field roles (workers, drivers, salesmen) submit work logs/expenses with photos in `PENDING` status. Owners/Managers approve with 1 tap to post to the ledger.
   - **Immutable Financial Safety:** Soft-deletes only; never silently overwrite finalized ledger rows—create adjustment entries + write `audit_logs`.

## 3. Hierarchical RBAC
`SUPER_ADMIN` (SaaS Owner: tenants, plans, templates, AI quotas)
  > `PRIMARY_OWNER` (full workspace authority, overrides, profit visibility, settlements)
  > `CO_OWNER` / `PARTNER` (configurable branch/item scope & split visibility)
  > `MANAGER` / `SALESMAN` (sales, expenses, stock, advances; no historical ledger deletion)
  > `CUSTODIAN` (family/external bank/JazzCash holder: sees & logs only own wallet transfers + net balance)
  > `CONTRIBUTOR` (worker/driver mobile portal: logs work/trips + photos, views own kharcha & pending balance)

## 4. Tech Stack & Coding Standards
- **Stack:** Next.js (App Router, TypeScript) + Tailwind CSS + shadcn/ui + Lucide Icons + Prisma + MySQL + Zod + Capacitor (Android).
- **Code Style:** Straightforward, clean, human-like code. No over-engineered abstractions, no `any` types, keep functions concise and modular.
- **API Pattern:** REST routes under `/api/v1/*` with Zod schemas, RBAC middleware guard on every endpoint, and standard `{ data, error, meta }` JSON envelopes.
- **Media:** Compress uploaded photos client-side to WebP (<400KB) before uploading.

## 5. UI/UX & "Funky Efficient" Design Skill Directive
Follow strict anti-slop product design rules—NEVER produce generic purple-gradient or bland gray SaaS screens:
- **Aesthetic Direction ("Tactile Neo-Bento"):** Expressive, energetic, warm, and ultra-scannable.
  - **Canvas & Surfaces:** Warm Off-White `#FAF8F4` background, Pure White `#FFFFFF` cards, Deep Ink `#141413` text & crisp `1.5px` ink/slate borders with playful subtle tactile offset shadows (`shadow-[3px_3px_0px_#141413]` on primary cards/buttons in light mode; clean high-contrast slate surfaces in dark mode).
  - **Semantic Funky Accents:**
    - Incoming / Profit / Approved: **Electric Mint-Lime** (`#B4F461` fill with `#141413` text, or `#16A34A` strong text)
    - Outgoing / Payables / Urgent Nudge: **Vibrant Coral** (`#FF5C35`)
    - Transfers / Primary Action: **Cobalt Pop** (`#3B5BFF`)
    - Pending Approval / Kharcha / Warnings: **Warm Amber** (`#F59E0B`)
- **Typography:** Expressive geometric display font (`Bricolage Grotesque` or `Space Grotesk`) for headings/KPI totals + crisp `Plus Jakarta Sans` for UI body. ALWAYS apply `tabular-nums` on every currency figure and ledger column.
- **Mobile-First Speed & Usability:**
  - Minimum `44x44px` touch targets, `≥8px` spacing between interactive controls, WCAG `4.5:1` contrast.
  - Bottom navigation bar on mobile with **max 5 items** (`Home`, `Ledger`, centered chunky `+ Quick Add`, `Stock/Units`, `People`).
  - **Bento Dashboard:** Asymmetric high-clarity bento cards showing: (1) My Wallet Balance, (2) Net To Receive vs. To Pay, (3) Smart Nudges / Pending Approvals (1-tap Approve / Confirm Estimate), (4) Quick Workspace Switcher pill at top.
  - **Plain-Language Microcopy:** Active, human verbs ("Give Kharcha", "Log Sale", "Mark Settled")—never robotic labels ("Submit Form", "Execute Ledger Mutation"). No emoji used as UI icons (use Lucide SVGs). Support RTL-ready CSS logical properties (`ms-`, `me-`, `ps-`, `pe-`) for future Urdu mode.
  - **Tactile Micro-Interactions:** Subtle spring press feedback (`active:translate-y-[1px]`) and skeleton loaders—never layout-shifting jumps (`CLS < 0.1`).

## 6. Build Roadmap (Completed Sprints 0–12)
- **Sprint 0–2:** Neo-Bento UI shell, Auth/Tenants/Workspaces/RBAC/Audit logs, Custodian Wallets, Double-Entry Split Ledger, Who Owes Whom.
- **Sprint 3–5:** Cost-Accumulating Units (layered costs, photos, pass-through, raw materials), Agreements (3 worker modes, fleet, partnerships, settlements), Flexible Recurring Schedules, Pagri/Assets, Smart Nudges, AI Smart Fill.
- **Sprint 6–8:** SaaS `/admin` Console, Dynamic Industry Templates, Offline Sync Queue, Capacitor Android, Party Khatta + WhatsApp/PDF Slips, Cross-Workspace Transfers, Monthly P&L & CSV Export, Full English + Urdu RTL, R2/S3 storage, QR Unit Tags, Morning Digest.
- **Sprint 9–12:** Public Landing + `/download` + APK Release Hosting, All Spaces Overview + Adaptive Workspace Modules, Multi-Item Branded Invoices + Proportional Bulk COGS + Monthly Budgets + 1-Tap Invite Links + Plan Limits + Full Backup, Custodian Pending Cash Handoff & Supplier Payout Requests, Urdu Smart Nudges & Multi-Industry Playbook (`docs/MULTI_INDUSTRY_PLAYBOOK.md`).

## 7. Multi-Agent Low-Token Handoff Protocol
1. Never scan the whole repo blindly. Read `docs/AGENT_CONTEXT.md`, `docs/DB_SCHEMA.md`, and `docs/CURRENT_SPRINT.md` first.
2. Only touch files required for the current sprint.
3. Before finishing, update `docs/CURRENT_SPRINT.md` (max 20 lines: Done, Files Changed, Known Issues, Next Step) and `docs/DB_SCHEMA.md` (if schema changed).
4. Return a short structured report: `Changed Files`, `Checks Run (build/lint/test)`, and `Blockers/Questions`.