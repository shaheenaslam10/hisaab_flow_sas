# Multi-Industry SaaS Playbook — Running HisaabFlow Everywhere

HisaabFlow was built on **universal financial primitives** (`Workspaces`, `Custodian Wallets`, `Double-Entry Ledger`, `Cost-Accumulating Units`, `Agreements & Work Logs`, `Recurring Schedules`, `Category Budgets`, and `Assets/Leases`) rather than hardcoded furniture tables.

Because of this architecture, you can onboard **any business, service shop, fleet, or household** from `/admin` in under 2 minutes — with **zero code changes**.

---

## 1. How to Launch a New Industry in 3 Steps (No Code)

1. **Sign in to `/admin/login`** as Platform Admin.
2. **Create an Industry Template** (`Industry Templates -> + New Template`):
   - Pick a unique code (e.g., `GARMENTS_SHOP`, `PHARMACY_CLINIC`, `SALON_STUDIO`, `TRANSPORT_FLEET`, `RESTAURANT_CAFE`).
   - Choose `defaultWorkspaceType` (`BUSINESS`, `BRANCH`, `GODOWN`, `HOME`, or `PERSONAL`).
   - Add industry-specific **Default Categories** (income, expense, kharcha).
   - Toggle **Default Enabled Modules** (`units`, `agreements`, `schedules`, `assets`) so new customers see ONLY the tabs relevant to their trade.
3. **Instant Live Availability:** The new template immediately appears in `/register` and `+ Add New Space` for all tenants. Existing workspaces can also toggle modules anytime under `/settings`.

---

## 2. Ready-to-Use Industry Blueprints

| Industry / Use Case | Space Type | Enabled Modules | How HisaabFlow Primitives Map Naturally |
| :--- | :--- | :--- | :--- |
| **Furniture Showroom & Workshop** | `BUSINESS` / `GODOWN` | Units, Agreements, Schedules, Assets | Refurbished/new units with layered costs (repair, polish, mirror, fittings, travel), QR tags, pass-through mattress bookings, 3 polish team modes, `pagri`/flex upkeep, raw materials (nails/wood). |
| **General Retail / Kiryana / Mobile Shop** | `BUSINESS` | Units, Schedules | Bulk `STOCK` units with proportional COGS, multi-item branded bills (`INV-XXXX`), customer *udhaar* + supplier credit, WhatsApp invoices & Khatta slips, monthly shop rent/electricity schedules. |
| **Garments / Boutique / Tailoring** | `BUSINESS` | Units, Agreements, Schedules | `MANUFACTURED` or `STOCK` items, tailor per-piece `WorkLog` + `kharcha` accounts, split customer advances & delivery balance, WhatsApp order receipts. |
| **Pharmacy / Clinic / Lab** | `BUSINESS` | Units, Schedules, Assets | Batch `STOCK` with low-stock reorder alerts, distributor credit payables, medical equipment maintenance schedules, monthly rent & staff salary schedules. |
| **Salon / Barbershop / Studio** | `BUSINESS` | Agreements, Schedules, Assets | Stylist commission splits (`PERCENT_PROFIT` agreements), daily/weekly payout slips, chair rent/lease tracking, product supplies & recurring bills. |
| **Transport / Rickshaw / Van Fleet** | `GODOWN` / `BUSINESS` | Agreements, Schedules, Assets | Each rickshaw/van tracked as a `VEHICLE` asset (purchase + maintenance logs); drivers log daily/monthly trips or 50/50 profit splits via Contributor mobile portal. |
| **Restaurant / Cafe / Catering** | `BUSINESS` | Units, Agreements, Schedules | Kitchen raw materials (`RAW_MATERIAL` low-stock alerts), daily cash till vs. JazzCash/bank custodian splits, supplier credit (milk/meat/groceries), daily/monthly staff advances. |
| **Household / Family Expenses** | `HOME` | Schedules, Assets | Zero business jargon (`Family & Vendors`, `Bills & Upkeep`), wife daily allowance, weekly milk, monthly/daily rashan, pampers, animals/hens feed, yearly gandum/rice, monthly category budgets (>80% warnings), per-member spending. |
| **Personal Wallet** | `PERSONAL` | Schedules | Private per-user space (`403` isolated from family/staff) for pocket cash, bank cards, borrow/lend tracking, and personal subscriptions. |

---

## 3. Scaling as a Commercial Multi-Tenant SaaS

- **Plans & Enforcement (`/admin`):** Control tenant growth with `FREE` (2 workspaces, 4 members), `PRO` (10 workspaces, 25 members), and `ENTERPRISE` (unlimited), plus monthly AI quota caps per tenant and instant tenant suspension.
- **Role-Based Privacy:** One owner can manage multiple businesses + family home + personal wallet under one login while assigning strictly isolated logins via **1-tap WhatsApp Invite Links** (e.g., Wife sees only Home; Salesman sees only Branch 2 without profit; JazzCash Custodian sees only their own account and submits pending cash handoffs/supplier payouts for 1-tap owner approval; Workers/Drivers see only their own Work & Kharcha portal).
- **Web + Android + Offline:** One Next.js + Capacitor codebase serves web browsers, PWA home-screen installs, and direct Android `.apk` updates hosted in `/admin` → `/download`, with offline transaction queueing (`clientRequestId` deduplication) and full English + Urdu RTL support.
