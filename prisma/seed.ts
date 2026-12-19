import "dotenv/config";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  Prisma,
  PrismaClient,
  type AgreementKind,
  type AgreementRateType,
  type AssetEventType,
  type AssetType,
  type CategoryKind,
  type PartyType,
  type ScheduleCadence,
  type ScheduleKind,
  type SettlementCycle,
  type TransactionKind,
  type TransactionStatus,
  type UnitCostType,
  type UnitMode,
  type UnitStatus,
  type WalletType,
  type WorkLogDirection,
  type WorkLogStatus,
  type WorkLogType,
  type WorkspaceRole,
  type WorkspaceTemplate,
  type WorkspaceType,
} from "../src/generated/prisma/client";
import {
  DEFAULT_INDUSTRY_TEMPLATES,
  getDefaultCategoriesForTemplate,
} from "../src/lib/template-seeds";

const scryptAsync = promisify(crypto.scrypt);

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

async function seedCategoriesForWorkspace(
  prisma: PrismaClient,
  workspaceId: string,
  template: WorkspaceTemplate
): Promise<Map<string, string>> {
  const defs = getDefaultCategoriesForTemplate(template);
  const existing = await prisma.category.findMany({
    where: { workspaceId, deletedAt: null },
  });
  const byName = new Map<string, string>(existing.map((c) => [c.name, c.id]));

  for (const def of defs) {
    if (!byName.has(def.name)) {
      const created = await prisma.category.create({
        data: {
          workspaceId,
          name: def.name,
          kind: def.kind as CategoryKind,
          icon: def.icon,
          color: def.color,
          isDefault: true,
        },
      });
      byName.set(created.name, created.id);
    }
  }

  return byName;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run prisma/seed.ts");
  }

  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const demoPasswordHash = await hashPassword("password123");

    const owner = await prisma.user.upsert({
      where: { email: "owner@hisaabflow.local" },
      update: {
        name: "You (Platform Owner)",
        phone: "+923001110001",
        isSuperAdmin: true,
        isActive: true,
        deletedAt: null,
      },
      create: {
        name: "You (Platform Owner)",
        email: "owner@hisaabflow.local",
        phone: "+923001110001",
        passwordHash: demoPasswordHash,
        isSuperAdmin: true,
        isActive: true,
      },
    });

    const father = await prisma.user.upsert({
      where: { email: "father@hisaabflow.local" },
      update: {
        name: "Father",
        phone: "+923001110002",
        isSuperAdmin: false,
        isActive: true,
        deletedAt: null,
      },
      create: {
        name: "Father",
        email: "father@hisaabflow.local",
        phone: "+923001110002",
        passwordHash: demoPasswordHash,
        isSuperAdmin: false,
        isActive: true,
      },
    });

    const brother = await prisma.user.upsert({
      where: { email: "brother@hisaabflow.local" },
      update: {
        name: "Brother",
        phone: "+923001110003",
        isSuperAdmin: false,
        isActive: true,
        deletedAt: null,
      },
      create: {
        name: "Brother",
        email: "brother@hisaabflow.local",
        phone: "+923001110003",
        passwordHash: demoPasswordHash,
        isSuperAdmin: false,
        isActive: true,
      },
    });

    const rafiq = await prisma.user.upsert({
      where: { email: "rafiq@hisaabflow.local" },
      update: {
        name: "Ustad Rafiq (Polish Team)",
        phone: "+923001110004",
        isSuperAdmin: false,
        isActive: true,
        deletedAt: null,
      },
      create: {
        name: "Ustad Rafiq (Polish Team)",
        email: "rafiq@hisaabflow.local",
        phone: "+923001110004",
        passwordHash: demoPasswordHash,
        isSuperAdmin: false,
        isActive: true,
      },
    });

    const tenant = await prisma.tenant.upsert({
      where: { id: "tenant-al-madina" },
      update: {
        name: "Al-Madina Furniture & Family",
        plan: "PRO",
        ownerUserId: owner.id,
        deletedAt: null,
      },
      create: {
        id: "tenant-al-madina",
        name: "Al-Madina Furniture & Family",
        plan: "PRO",
        ownerUserId: owner.id,
      },
    });

    const workspaceDefs: Array<{
      id: string;
      name: string;
      type: WorkspaceType;
      template: WorkspaceTemplate;
    }> = [
      {
        id: "ws-main-shop",
        name: "Main Furniture Shop",
        type: "BUSINESS",
        template: "FURNITURE_SHOP",
      },
      {
        id: "ws-godown",
        name: "Godown & Workshop",
        type: "GODOWN",
        template: "WORKSHOP_FLEET",
      },
      {
        id: "ws-home",
        name: "Home Expenses",
        type: "HOME",
        template: "HOME_HOUSEHOLD",
      },
      {
        id: "ws-personal",
        name: "Personal",
        type: "PERSONAL",
        template: "CUSTOM",
      },
    ];

    const categoriesByWs = new Map<string, Map<string, string>>();

    for (const ws of workspaceDefs) {
      await prisma.workspace.upsert({
        where: { id: ws.id },
        update: {
          name: ws.name,
          type: ws.type,
          template: ws.template,
          currency: "PKR",
          isActive: true,
          deletedAt: null,
        },
        create: {
          id: ws.id,
          tenantId: tenant.id,
          name: ws.name,
          type: ws.type,
          template: ws.template,
          currency: "PKR",
          isActive: true,
        },
      });

      const catMap = await seedCategoriesForWorkspace(prisma, ws.id, ws.template);
      categoriesByWs.set(ws.id, catMap);
    }

    const membershipDefs: Array<{
      workspaceId: string;
      userId: string;
      role: WorkspaceRole;
      canViewProfit: boolean;
      scopeNote: string | null;
    }> = [
      {
        workspaceId: "ws-main-shop",
        userId: father.id,
        role: "PRIMARY_OWNER",
        canViewProfit: true,
        scopeNote: "Showroom head & final settlements",
      },
      {
        workspaceId: "ws-main-shop",
        userId: brother.id,
        role: "CO_OWNER",
        canViewProfit: true,
        scopeNote: "Showroom sales & partner split",
      },
      {
        workspaceId: "ws-main-shop",
        userId: owner.id,
        role: "CUSTODIAN",
        canViewProfit: false,
        scopeNote: "Family bank & JazzCash custodian",
      },
      {
        workspaceId: "ws-main-shop",
        userId: rafiq.id,
        role: "CONTRIBUTOR",
        canViewProfit: false,
        scopeNote: "Off-site polish team — wardrobe & bed sets",
      },
      {
        workspaceId: "ws-godown",
        userId: father.id,
        role: "PRIMARY_OWNER",
        canViewProfit: true,
        scopeNote: "Raw wood stock & labor authority",
      },
      {
        workspaceId: "ws-godown",
        userId: brother.id,
        role: "CO_OWNER",
        canViewProfit: true,
        scopeNote: "Workshop dispatch & inventory",
      },
      {
        workspaceId: "ws-home",
        userId: owner.id,
        role: "PRIMARY_OWNER",
        canViewProfit: true,
        scopeNote: "Household budget & recurring schedules",
      },
      {
        workspaceId: "ws-personal",
        userId: owner.id,
        role: "PRIMARY_OWNER",
        canViewProfit: true,
        scopeNote: "Private personal ledger",
      },
    ];

    for (const m of membershipDefs) {
      await prisma.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: m.workspaceId,
            userId: m.userId,
          },
        },
        update: {
          role: m.role,
          canViewProfit: m.canViewProfit,
          scopeNote: m.scopeNote,
          isActive: true,
          deletedAt: null,
        },
        create: {
          workspaceId: m.workspaceId,
          userId: m.userId,
          role: m.role,
          canViewProfit: m.canViewProfit,
          scopeNote: m.scopeNote,
          isActive: true,
        },
      });
    }

    // Sprint 2 Wallets
    const walletDefs: Array<{
      id: string;
      workspaceId: string;
      ownerUserId: string | null;
      name: string;
      type: WalletType;
      isExternalCustodian: boolean;
      openingBalance: string;
    }> = [
      {
        id: "wal-shop-father",
        workspaceId: "ws-main-shop",
        ownerUserId: father.id,
        name: "Father Cash",
        type: "CASH_HAND",
        isExternalCustodian: false,
        openingBalance: "50000.00",
      },
      {
        id: "wal-shop-brother",
        workspaceId: "ws-main-shop",
        ownerUserId: brother.id,
        name: "Brother Cash",
        type: "CASH_HAND",
        isExternalCustodian: false,
        openingBalance: "35000.00",
      },
      {
        id: "wal-shop-till",
        workspaceId: "ws-main-shop",
        ownerUserId: null,
        name: "Shop Till",
        type: "SHOP_TILL",
        isExternalCustodian: false,
        openingBalance: "25000.00",
      },
      {
        id: "wal-shop-jazzcash",
        workspaceId: "ws-main-shop",
        ownerUserId: owner.id,
        name: "My JazzCash / Bank",
        type: "CUSTODIAN_EXTERNAL",
        isExternalCustodian: true,
        openingBalance: "0.00",
      },
      {
        id: "wal-godown-cash",
        workspaceId: "ws-godown",
        ownerUserId: father.id,
        name: "Workshop Cash",
        type: "CASH_HAND",
        isExternalCustodian: false,
        openingBalance: "40000.00",
      },
      {
        id: "wal-home-box",
        workspaceId: "ws-home",
        ownerUserId: owner.id,
        name: "Home Cash Box",
        type: "CASH_HAND",
        isExternalCustodian: false,
        openingBalance: "35000.00",
      },
      {
        id: "wal-home-wife",
        workspaceId: "ws-home",
        ownerUserId: null,
        name: "Wife Daily Allowance",
        type: "CASH_HAND",
        isExternalCustodian: false,
        openingBalance: "15000.00",
      },
      {
        id: "wal-personal-cash",
        workspaceId: "ws-personal",
        ownerUserId: owner.id,
        name: "Pocket Cash",
        type: "CASH_HAND",
        isExternalCustodian: false,
        openingBalance: "18000.00",
      },
    ];

    for (const w of walletDefs) {
      await prisma.wallet.upsert({
        where: { id: w.id },
        update: {
          name: w.name,
          type: w.type,
          ownerUserId: w.ownerUserId,
          isExternalCustodian: w.isExternalCustodian,
          openingBalance: new Prisma.Decimal(w.openingBalance),
          isActive: true,
          deletedAt: null,
        },
        create: {
          id: w.id,
          workspaceId: w.workspaceId,
          ownerUserId: w.ownerUserId,
          name: w.name,
          type: w.type,
          isExternalCustodian: w.isExternalCustodian,
          openingBalance: new Prisma.Decimal(w.openingBalance),
          isActive: true,
        },
      });
    }

    // Sprint 2 Parties
    const partyDefs: Array<{
      id: string;
      workspaceId: string;
      linkedUserId: string | null;
      name: string;
      phone: string | null;
      type: PartyType;
      openingBalance: string;
      notes: string | null;
    }> = [
      {
        id: "pty-rafiq",
        workspaceId: "ws-main-shop",
        linkedUserId: rafiq.id,
        name: "Ustad Rafiq (Polish Team)",
        phone: "+923001110004",
        type: "WORKER",
        openingBalance: "0.00",
        notes: "Off-site polish team — daily kharcha + weekly settlement",
      },
      {
        id: "pty-master-foam",
        workspaceId: "ws-main-shop",
        linkedUserId: null,
        name: "Master Foam Agency",
        phone: "+923214455661",
        type: "SUPPLIER",
        openingBalance: "-55000.00",
        notes: "Credit mattress & foam supplier",
      },
      {
        id: "pty-haji-tariq",
        workspaceId: "ws-main-shop",
        linkedUserId: null,
        name: "Haji Tariq (Customer)",
        phone: "+923009988776",
        type: "CUSTOMER",
        openingBalance: "0.00",
        notes: "Bridal bedroom set order",
      },
      {
        id: "pty-driver-bilal",
        workspaceId: "ws-main-shop",
        linkedUserId: null,
        name: "Loader Rickshaw - Bilal",
        phone: "+923451122334",
        type: "DRIVER",
        openingBalance: "-2400.00",
        notes: "Showroom to customer delivery trips",
      },
      {
        id: "pty-external-polish",
        workspaceId: "ws-main-shop",
        linkedUserId: null,
        name: "External Polish Squad (On-Demand)",
        phone: "+923015566778",
        type: "WORKER",
        openingBalance: "0.00",
        notes: "Per-job external polish team — no daily kharcha",
      },
      {
        id: "pty-chacha-akram",
        workspaceId: "ws-main-shop",
        linkedUserId: null,
        name: "Chacha Akram (Partner)",
        phone: "+923007788990",
        type: "PARTNER",
        openingBalance: "0.00",
        notes: "Right Side Display Section — rent + 50% profit split",
      },
    ];

    for (const p of partyDefs) {
      await prisma.party.upsert({
        where: { id: p.id },
        update: {
          name: p.name,
          phone: p.phone,
          type: p.type,
          linkedUserId: p.linkedUserId,
          openingBalance: new Prisma.Decimal(p.openingBalance),
          notes: p.notes,
          isActive: true,
          deletedAt: null,
        },
        create: {
          id: p.id,
          workspaceId: p.workspaceId,
          linkedUserId: p.linkedUserId,
          name: p.name,
          phone: p.phone,
          type: p.type,
          openingBalance: new Prisma.Decimal(p.openingBalance),
          notes: p.notes,
          isActive: true,
        },
      });
    }

    // Sprint 2 Realistic Sample Transactions (idempotent by deterministic id)
    const shopCats = categoriesByWs.get("ws-main-shop");
    const homeCats = categoriesByWs.get("ws-home");
    const now = Date.now();

    const txDefs: Array<{
      id: string;
      workspaceId: string;
      kind: TransactionKind;
      status: TransactionStatus;
      totalAmount: string;
      occurredAt: Date;
      title: string;
      notes: string | null;
      categoryId: string | null;
      partyId: string | null;
      createdByUserId: string;
      approvedByUserId: string | null;
      lines: Array<{
        walletId?: string;
        partyId?: string;
        amountDelta: string;
        lineNote?: string;
      }>;
    }> = [
      {
        id: "tx-seed-split-sale",
        workspaceId: "ws-main-shop",
        kind: "INCOME",
        status: "POSTED",
        totalAmount: "65000.00",
        occurredAt: new Date(now - 6 * 60 * 60 * 1000),
        title: "Sheesham Bedroom Set Sale (Split Receipt)",
        notes: "Rs. 20k advance to Father, Rs. 30k to Brother, Rs. 15k balance due",
        categoryId: shopCats?.get("Furniture Sale") ?? null,
        partyId: "pty-haji-tariq",
        createdByUserId: father.id,
        approvedByUserId: father.id,
        lines: [
          { walletId: "wal-shop-father", amountDelta: "20000.00", lineNote: "Advance received by Father" },
          { walletId: "wal-shop-brother", amountDelta: "30000.00", lineNote: "Delivery payment to Brother" },
          { partyId: "pty-haji-tariq", amountDelta: "15000.00", lineNote: "Remaining customer balance due" },
        ],
      },
      {
        id: "tx-seed-split-cost",
        workspaceId: "ws-main-shop",
        kind: "EXPENSE",
        status: "POSTED",
        totalAmount: "6300.00",
        occurredAt: new Date(now - 5 * 60 * 60 * 1000),
        title: "Wardrobe Polish & Fittings (Split Cost)",
        notes: "Polish paid by Father + handles/locks paid by Brother",
        categoryId: shopCats?.get("Polish") ?? null,
        partyId: null,
        createdByUserId: brother.id,
        approvedByUserId: brother.id,
        lines: [
          { walletId: "wal-shop-father", amountDelta: "-4500.00", lineNote: "Polish materials paid by Father" },
          { walletId: "wal-shop-brother", amountDelta: "-1800.00", lineNote: "Handles & locks paid by Brother" },
        ],
      },
      {
        id: "tx-seed-custodian-pay",
        workspaceId: "ws-main-shop",
        kind: "SETTLEMENT",
        status: "POSTED",
        totalAmount: "40000.00",
        occurredAt: new Date(now - 4 * 60 * 60 * 1000),
        title: "Master Foam Supplier Payment via My JazzCash",
        notes: "Paid from family custodian JazzCash — shop owes custodian Rs. 40,000",
        categoryId: null,
        partyId: "pty-master-foam",
        createdByUserId: owner.id,
        approvedByUserId: father.id,
        lines: [
          { walletId: "wal-shop-jazzcash", amountDelta: "-40000.00", lineNote: "Paid from My JazzCash / Bank" },
          { partyId: "pty-master-foam", amountDelta: "40000.00", lineNote: "Reduced supplier credit payable" },
        ],
      },
      {
        id: "tx-seed-kharcha",
        workspaceId: "ws-main-shop",
        kind: "ADVANCE_KHARCHA",
        status: "POSTED",
        totalAmount: "2000.00",
        occurredAt: new Date(now - 2 * 60 * 60 * 1000),
        title: "Daily Kharcha to Ustad Rafiq",
        notes: "Afternoon kharcha from counter till",
        categoryId: shopCats?.get("Worker Kharcha") ?? null,
        partyId: "pty-rafiq",
        createdByUserId: father.id,
        approvedByUserId: father.id,
        lines: [
          { walletId: "wal-shop-till", amountDelta: "-2000.00", lineNote: "Cash handed from Shop Till" },
          { partyId: "pty-rafiq", amountDelta: "2000.00", lineNote: "Advance kharcha balance" },
        ],
      },
      {
        id: "tx-seed-pending-polish",
        workspaceId: "ws-main-shop",
        kind: "EXPENSE",
        status: "PENDING",
        totalAmount: "18000.00",
        occurredAt: new Date(now - 35 * 60 * 1000),
        title: "Polish Team submitted 3 wardrobes",
        notes: "Walnut matte polish completed — awaiting 1-tap owner approval",
        categoryId: shopCats?.get("Polish") ?? null,
        partyId: "pty-rafiq",
        createdByUserId: rafiq.id,
        approvedByUserId: null,
        lines: [
          { partyId: "pty-rafiq", amountDelta: "-18000.00", lineNote: "3 wardrobes x Rs. 6,000 payable on approval" },
        ],
      },
      {
        id: "tx-seed-home-milk",
        workspaceId: "ws-home",
        kind: "EXPENSE",
        status: "POSTED",
        totalAmount: "2800.00",
        occurredAt: new Date(now - 3 * 60 * 60 * 1000),
        title: "Weekly Milk Settlement",
        notes: "2 liters daily x 7 days",
        categoryId: homeCats?.get("Weekly Milk") ?? null,
        partyId: null,
        createdByUserId: owner.id,
        approvedByUserId: owner.id,
        lines: [
          { walletId: "wal-home-box", amountDelta: "-2800.00", lineNote: "Paid from Home Cash Box" },
        ],
      },
      {
        id: "tx-seed-home-feed",
        workspaceId: "ws-home",
        kind: "EXPENSE",
        status: "POSTED",
        totalAmount: "1200.00",
        occurredAt: new Date(now - 1 * 60 * 60 * 1000),
        title: "Animals / Hens Feed Bag",
        notes: "10kg mixed feed from mandi",
        categoryId: homeCats?.get("Animals / Hens Feed") ?? null,
        partyId: null,
        createdByUserId: owner.id,
        approvedByUserId: owner.id,
        lines: [
          { walletId: "wal-home-box", amountDelta: "-1200.00", lineNote: "Paid from Home Cash Box" },
        ],
      },
    ];

    for (const txDef of txDefs) {
      const exists = await prisma.transaction.findUnique({
        where: { id: txDef.id },
        select: { id: true },
      });
      if (!exists) {
        await prisma.transaction.create({
          data: {
            id: txDef.id,
            workspaceId: txDef.workspaceId,
            kind: txDef.kind,
            status: txDef.status,
            totalAmount: new Prisma.Decimal(txDef.totalAmount),
            occurredAt: txDef.occurredAt,
            title: txDef.title,
            notes: txDef.notes,
            categoryId: txDef.categoryId,
            partyId: txDef.partyId,
            createdByUserId: txDef.createdByUserId,
            approvedByUserId: txDef.approvedByUserId,
            approvedAt: txDef.approvedByUserId ? txDef.occurredAt : null,
            lines: {
              create: txDef.lines.map((line) => ({
                walletId: line.walletId ?? null,
                partyId: line.partyId ?? null,
                amountDelta: new Prisma.Decimal(line.amountDelta),
                lineNote: line.lineNote ?? null,
              })),
            },
          },
        });
      }
    }

    // Sprint 3 Cost-Accumulating Units, Pass-Through Bookings & Raw Materials
    const unitDefs: Array<{
      id: string;
      workspaceId: string;
      code: string;
      title: string;
      description: string | null;
      mode: UnitMode;
      status: UnitStatus;
      quantity: string;
      unitOfMeasure: string;
      lowStockThreshold: string | null;
      supplierPartyId: string | null;
      customerPartyId: string | null;
      expectedSalePrice: string | null;
    }> = [
      {
        id: "unit-fur-101",
        workspaceId: "ws-main-shop",
        code: "FUR-101",
        title: "Refurbished 3-Door Sheesham Wardrobe",
        description: "Bought second-hand, repaired, walnut polished, new mirror & brass locks",
        mode: "REFURBISH",
        status: "READY",
        quantity: "1.00",
        unitOfMeasure: "pcs",
        lowStockThreshold: null,
        supplierPartyId: null,
        customerPartyId: null,
        expectedSalePrice: "42000.00",
      },
      {
        id: "unit-fur-102",
        workspaceId: "ws-main-shop",
        code: "FUR-102",
        title: "Master Celeste Mattress (Booked)",
        description: "Pass-through customer booking sourced from Master Foam Agency",
        mode: "PASS_THROUGH",
        status: "BOOKED",
        quantity: "1.00",
        unitOfMeasure: "pcs",
        lowStockThreshold: null,
        supplierPartyId: "pty-master-foam",
        customerPartyId: "pty-haji-tariq",
        expectedSalePrice: "32000.00",
      },
      {
        id: "unit-fur-103",
        workspaceId: "ws-main-shop",
        code: "FUR-103",
        title: "Executive Office Desk (Agency Credit)",
        description: "3 ready office desks bought on supplier credit",
        mode: "STOCK",
        status: "READY",
        quantity: "3.00",
        unitOfMeasure: "pcs",
        lowStockThreshold: "1.00",
        supplierPartyId: "pty-master-foam",
        customerPartyId: null,
        expectedSalePrice: "66000.00",
      },
      {
        id: "unit-raw-201",
        workspaceId: "ws-godown",
        code: "RAW-201",
        title: "1.5-inch Brass Nails",
        description: "Workshop cabinet & wardrobe assembly nails",
        mode: "RAW_MATERIAL",
        status: "READY",
        quantity: "2.00",
        unitOfMeasure: "kg",
        lowStockThreshold: "5.00",
        supplierPartyId: null,
        customerPartyId: null,
        expectedSalePrice: null,
      },
      {
        id: "unit-raw-202",
        workspaceId: "ws-godown",
        code: "RAW-202",
        title: "Lacquer Polish Spirit",
        description: "Matte walnut finishing lacquer stock",
        mode: "RAW_MATERIAL",
        status: "READY",
        quantity: "12.00",
        unitOfMeasure: "ltr",
        lowStockThreshold: "5.00",
        supplierPartyId: null,
        customerPartyId: null,
        expectedSalePrice: null,
      },
    ];

    for (const u of unitDefs) {
      await prisma.unit.upsert({
        where: { id: u.id },
        update: {
          code: u.code,
          title: u.title,
          description: u.description,
          mode: u.mode,
          status: u.status,
          quantity: new Prisma.Decimal(u.quantity),
          unitOfMeasure: u.unitOfMeasure,
          lowStockThreshold: u.lowStockThreshold
            ? new Prisma.Decimal(u.lowStockThreshold)
            : null,
          supplierPartyId: u.supplierPartyId,
          customerPartyId: u.customerPartyId,
          expectedSalePrice: u.expectedSalePrice
            ? new Prisma.Decimal(u.expectedSalePrice)
            : null,
          deletedAt: null,
        },
        create: {
          id: u.id,
          workspaceId: u.workspaceId,
          code: u.code,
          title: u.title,
          description: u.description,
          mode: u.mode,
          status: u.status,
          quantity: new Prisma.Decimal(u.quantity),
          unitOfMeasure: u.unitOfMeasure,
          lowStockThreshold: u.lowStockThreshold
            ? new Prisma.Decimal(u.lowStockThreshold)
            : null,
          supplierPartyId: u.supplierPartyId,
          customerPartyId: u.customerPartyId,
          expectedSalePrice: u.expectedSalePrice
            ? new Prisma.Decimal(u.expectedSalePrice)
            : null,
        },
      });
    }

    const unitCostDefs: Array<{
      id: string;
      txId: string;
      unitId: string;
      workspaceId: string;
      costType: UnitCostType;
      label: string;
      amount: string;
      paidByWalletId: string | null;
      partyId: string | null;
      createdByUserId: string;
    }> = [
      {
        id: "uc-fur101-purchase",
        txId: "tx-uc-fur101-purchase",
        unitId: "unit-fur-101",
        workspaceId: "ws-main-shop",
        costType: "PURCHASE",
        label: "Old Wardrobe Purchase",
        amount: "18000.00",
        paidByWalletId: "wal-shop-father",
        partyId: null,
        createdByUserId: father.id,
      },
      {
        id: "uc-fur101-repair",
        txId: "tx-uc-fur101-repair",
        unitId: "unit-fur-101",
        workspaceId: "ws-main-shop",
        costType: "REPAIR",
        label: "Carpentry Repair",
        amount: "2500.00",
        paidByWalletId: "wal-shop-father",
        partyId: null,
        createdByUserId: father.id,
      },
      {
        id: "uc-fur101-polish",
        txId: "tx-uc-fur101-polish",
        unitId: "unit-fur-101",
        workspaceId: "ws-main-shop",
        costType: "POLISH",
        label: "Walnut Polish Work",
        amount: "4500.00",
        paidByWalletId: "wal-shop-father",
        partyId: null,
        createdByUserId: father.id,
      },
      {
        id: "uc-fur101-mirror",
        txId: "tx-uc-fur101-mirror",
        unitId: "unit-fur-101",
        workspaceId: "ws-main-shop",
        costType: "MIRROR",
        label: "Full-Length Mirror Glass",
        amount: "3000.00",
        paidByWalletId: "wal-shop-brother",
        partyId: null,
        createdByUserId: brother.id,
      },
      {
        id: "uc-fur101-fittings",
        txId: "tx-uc-fur101-fittings",
        unitId: "unit-fur-101",
        workspaceId: "ws-main-shop",
        costType: "FITTINGS",
        label: "Brass Handles & Locks",
        amount: "1800.00",
        paidByWalletId: "wal-shop-brother",
        partyId: null,
        createdByUserId: brother.id,
      },
      {
        id: "uc-fur102-source",
        txId: "tx-uc-fur102-source",
        unitId: "unit-fur-102",
        workspaceId: "ws-main-shop",
        costType: "PASS_THROUGH_SOURCE",
        label: "Mattress sourced from Master Foam Agency",
        amount: "28000.00",
        paidByWalletId: null,
        partyId: "pty-master-foam",
        createdByUserId: father.id,
      },
      {
        id: "uc-fur103-credit",
        txId: "tx-uc-fur103-credit",
        unitId: "unit-fur-103",
        workspaceId: "ws-main-shop",
        costType: "PURCHASE",
        label: "3 Executive Desks on Agency Credit",
        amount: "45000.00",
        paidByWalletId: null,
        partyId: "pty-master-foam",
        createdByUserId: brother.id,
      },
    ];

    for (const uc of unitCostDefs) {
      const existingCost = await prisma.unitCost.findUnique({
        where: { id: uc.id },
        select: { id: true },
      });
      if (!existingCost) {
        const amountDec = new Prisma.Decimal(uc.amount);
        await prisma.transaction.upsert({
          where: { id: uc.txId },
          update: {},
          create: {
            id: uc.txId,
            workspaceId: uc.workspaceId,
            kind: "EXPENSE",
            status: "POSTED",
            totalAmount: amountDec,
            occurredAt: new Date(now - 8 * 60 * 60 * 1000),
            title: `${uc.label}`,
            notes: `Seeded unit cost (${uc.costType})`,
            partyId: uc.partyId,
            createdByUserId: uc.createdByUserId,
            approvedByUserId: uc.createdByUserId,
            approvedAt: new Date(now - 8 * 60 * 60 * 1000),
            lines: {
              create: [
                uc.paidByWalletId
                  ? {
                      walletId: uc.paidByWalletId,
                      amountDelta: amountDec.neg(),
                      lineNote: uc.label,
                    }
                  : {
                      partyId: uc.partyId!,
                      amountDelta: amountDec.neg(),
                      lineNote: `${uc.label} (credit payable)`,
                    },
              ],
            },
          },
        });

        await prisma.unitCost.create({
          data: {
            id: uc.id,
            unitId: uc.unitId,
            workspaceId: uc.workspaceId,
            costType: uc.costType,
            label: uc.label,
            amount: amountDec,
            occurredAt: new Date(now - 8 * 60 * 60 * 1000),
            paidByWalletId: uc.paidByWalletId,
            partyId: uc.partyId,
            transactionId: uc.txId,
            createdByUserId: uc.createdByUserId,
          },
        });
      }
    }

    // Sprint 4 Agreements & WorkLogs (Workers, Fleet Drivers, Partnerships)
    const agreementDefs: Array<{
      id: string;
      workspaceId: string;
      partyId: string;
      title: string;
      scopeLabel: string | null;
      kind: AgreementKind;
      settlementCycle: SettlementCycle;
      hasKharchaAccount: boolean;
      rateType: AgreementRateType;
      fixedAmount: string | null;
      profitSharePct: string | null;
      notes: string | null;
    }> = [
      {
        id: "agr-rafiq-polish",
        workspaceId: "ws-main-shop",
        partyId: "pty-rafiq",
        title: "Off-Site Polish Team (Weekly)",
        scopeLabel: "Godown Polish Team",
        kind: "ASSOCIATED_TEAM",
        settlementCycle: "WEEKLY",
        hasKharchaAccount: true,
        rateType: "PER_PIECE",
        fixedAmount: "4500.00",
        profitSharePct: null,
        notes: "Daily kharcha deducted at weekly polish settlement",
      },
      {
        id: "agr-external-polish",
        workspaceId: "ws-main-shop",
        partyId: "pty-external-polish",
        title: "External Polish Squad (Per Job)",
        scopeLabel: "Overflow Showroom Orders",
        kind: "ON_DEMAND_TEAM",
        settlementCycle: "ON_DEMAND",
        hasKharchaAccount: false,
        rateType: "PER_PIECE",
        fixedAmount: null,
        profitSharePct: null,
        notes: "Per-job payout only — no kharcha advances",
      },
      {
        id: "agr-bilal-rickshaw",
        workspaceId: "ws-main-shop",
        partyId: "pty-driver-bilal",
        title: "Loader Rickshaw #1 (50% Net Split)",
        scopeLabel: "Loader Rickshaw #1",
        kind: "FLEET_DRIVER",
        settlementCycle: "DAILY",
        hasKharchaAccount: false,
        rateType: "PERCENT_PROFIT",
        fixedAmount: null,
        profitSharePct: "50.00",
        notes: "Driver submits daily gross fares minus fuel; 50% owner share",
      },
      {
        id: "agr-branch-b-partner",
        workspaceId: "ws-main-shop",
        partyId: "pty-chacha-akram",
        title: "Branch B Half-Profit Partner",
        scopeLabel: "Right Side Display Section",
        kind: "PARTNER_BRANCH_SPLIT",
        settlementCycle: "MONTHLY",
        hasKharchaAccount: false,
        rateType: "HYBRID_RENT_PLUS_SPLIT",
        fixedAmount: "25000.00",
        profitSharePct: "50.00",
        notes: "Monthly Rs. 25,000 section rent/fee + 50% net profit share",
      },
    ];

    for (const agr of agreementDefs) {
      await prisma.agreement.upsert({
        where: { id: agr.id },
        update: {
          title: agr.title,
          scopeLabel: agr.scopeLabel,
          kind: agr.kind,
          settlementCycle: agr.settlementCycle,
          hasKharchaAccount: agr.hasKharchaAccount,
          rateType: agr.rateType,
          fixedAmount: agr.fixedAmount ? new Prisma.Decimal(agr.fixedAmount) : null,
          profitSharePct: agr.profitSharePct
            ? new Prisma.Decimal(agr.profitSharePct)
            : null,
          notes: agr.notes,
          isActive: true,
          deletedAt: null,
        },
        create: {
          id: agr.id,
          workspaceId: agr.workspaceId,
          partyId: agr.partyId,
          title: agr.title,
          scopeLabel: agr.scopeLabel,
          kind: agr.kind,
          settlementCycle: agr.settlementCycle,
          hasKharchaAccount: agr.hasKharchaAccount,
          rateType: agr.rateType,
          fixedAmount: agr.fixedAmount ? new Prisma.Decimal(agr.fixedAmount) : null,
          profitSharePct: agr.profitSharePct
            ? new Prisma.Decimal(agr.profitSharePct)
            : null,
          notes: agr.notes,
          isActive: true,
        },
      });
    }

    const workLogDefs: Array<{
      id: string;
      txId: string | null;
      workspaceId: string;
      agreementId: string;
      partyId: string;
      unitId: string | null;
      logType: WorkLogType;
      direction: WorkLogDirection;
      status: WorkLogStatus;
      title: string;
      quantity: string;
      grossAmount: string;
      deductionAmount: string;
      payableAmount: string;
      addCostToUnit: boolean;
      notes: string | null;
      submittedByUserId: string;
      reviewedByUserId: string | null;
    }> = [
      {
        id: "wl-rafiq-fur101",
        txId: "tx-wl-rafiq-fur101",
        workspaceId: "ws-main-shop",
        agreementId: "agr-rafiq-polish",
        partyId: "pty-rafiq",
        unitId: "unit-fur-101",
        logType: "WORK_PIECE",
        direction: "WORKSPACE_OWES_PARTY",
        status: "APPROVED",
        title: "Walnut polish completed on FUR-101 Wardrobe",
        quantity: "1.00",
        grossAmount: "4500.00",
        deductionAmount: "0.00",
        payableAmount: "4500.00",
        addCostToUnit: false,
        notes: "Approved for weekly settlement",
        submittedByUserId: rafiq.id,
        reviewedByUserId: father.id,
      },
      {
        id: "wl-rafiq-pending",
        txId: null,
        workspaceId: "ws-main-shop",
        agreementId: "agr-rafiq-polish",
        partyId: "pty-rafiq",
        unitId: null,
        logType: "WORK_PIECE",
        direction: "WORKSPACE_OWES_PARTY",
        status: "PENDING",
        title: "Polish on 2 dining chairs & side tables",
        quantity: "2.00",
        grossAmount: "3200.00",
        deductionAmount: "0.00",
        payableAmount: "3200.00",
        addCostToUnit: false,
        notes: "Ready in godown — awaiting owner 1-tap approval",
        submittedByUserId: rafiq.id,
        reviewedByUserId: null,
      },
      {
        id: "wl-bilal-daily",
        txId: null,
        workspaceId: "ws-main-shop",
        agreementId: "agr-bilal-rickshaw",
        partyId: "pty-driver-bilal",
        unitId: null,
        logType: "FLEET_TRIP",
        direction: "PARTY_OWES_WORKSPACE",
        status: "PENDING",
        title: "Daily Rickshaw #1 Run (4 deliveries)",
        quantity: "4.00",
        grossAmount: "4000.00",
        deductionAmount: "800.00",
        payableAmount: "1600.00",
        addCostToUnit: false,
        notes: "Gross Rs. 4,000 minus Rs. 800 fuel -> 50% owner share Rs. 1,600",
        submittedByUserId: brother.id,
        reviewedByUserId: null,
      },
    ];

    for (const wl of workLogDefs) {
      const exists = await prisma.workLog.findUnique({
        where: { id: wl.id },
        select: { id: true },
      });
      if (!exists) {
        let approvalTransactionId: string | null = null;
        if (wl.status === "APPROVED" && wl.txId) {
          const payDec = new Prisma.Decimal(wl.payableAmount);
          await prisma.transaction.upsert({
            where: { id: wl.txId },
            update: {},
            create: {
              id: wl.txId,
              workspaceId: wl.workspaceId,
              kind:
                wl.direction === "WORKSPACE_OWES_PARTY" ? "EXPENSE" : "INCOME",
              status: "POSTED",
              totalAmount: payDec,
              occurredAt: new Date(now - 3 * 60 * 60 * 1000),
              title: wl.title,
              notes: "Seeded approved work log",
              partyId: wl.partyId,
              createdByUserId: wl.reviewedByUserId ?? father.id,
              approvedByUserId: wl.reviewedByUserId ?? father.id,
              approvedAt: new Date(now - 3 * 60 * 60 * 1000),
              lines: {
                create: [
                  {
                    partyId: wl.partyId,
                    amountDelta:
                      wl.direction === "WORKSPACE_OWES_PARTY"
                        ? payDec.neg()
                        : payDec,
                    lineNote: "Approved work log credit",
                  },
                ],
              },
            },
          });
          approvalTransactionId = wl.txId;
        }

        await prisma.workLog.create({
          data: {
            id: wl.id,
            workspaceId: wl.workspaceId,
            agreementId: wl.agreementId,
            partyId: wl.partyId,
            unitId: wl.unitId,
            logType: wl.logType,
            direction: wl.direction,
            status: wl.status,
            occurredAt: new Date(now - 45 * 60 * 1000),
            title: wl.title,
            quantity: new Prisma.Decimal(wl.quantity),
            grossAmount: new Prisma.Decimal(wl.grossAmount),
            deductionAmount: new Prisma.Decimal(wl.deductionAmount),
            payableAmount: new Prisma.Decimal(wl.payableAmount),
            addCostToUnit: wl.addCostToUnit,
            notes: wl.notes,
            submittedByUserId: wl.submittedByUserId,
            reviewedByUserId: wl.reviewedByUserId,
            reviewedAt: wl.reviewedByUserId
              ? new Date(now - 3 * 60 * 60 * 1000)
              : null,
            approvalTransactionId,
          },
        });
      }
    }

    // Sprint 5 Capital Assets / Pagri / Leases & Flexible Recurring Schedules
    const dayMs = 24 * 60 * 60 * 1000;
    const assetDefs: Array<{
      id: string;
      workspaceId: string;
      name: string;
      assetType: AssetType;
      depositAmount: string;
      depositLabel: string | null;
      monthlyRent: string | null;
      assignedPartyId: string | null;
      maintenanceCycleMonths: number | null;
      nextMaintenanceDueAt: Date | null;
      leaseRenewalDueAt: Date | null;
      notes: string | null;
    }> = [
      {
        id: "ast-main-shop",
        workspaceId: "ws-main-shop",
        name: "Main Shop (Flex & Bamboo)",
        assetType: "SHOP_LEASE",
        depositAmount: "500000.00",
        depositLabel: "Pagri",
        monthlyRent: "45000.00",
        assignedPartyId: null,
        maintenanceCycleMonths: 18,
        nextMaintenanceDueAt: new Date(now + 5 * dayMs),
        leaseRenewalDueAt: new Date(now + 90 * dayMs),
        notes: "Showroom lease with periodic flex & bamboo front structure upkeep",
      },
      {
        id: "ast-rickshaw-1",
        workspaceId: "ws-main-shop",
        name: "Loader Rickshaw #1",
        assetType: "VEHICLE",
        depositAmount: "380000.00",
        depositLabel: "Purchase Value",
        monthlyRent: null,
        assignedPartyId: "pty-driver-bilal",
        maintenanceCycleMonths: 2,
        nextMaintenanceDueAt: new Date(now + 22 * dayMs),
        leaseRenewalDueAt: null,
        notes: "200cc showroom delivery loader driven by Bilal (50% profit split)",
      },
      {
        id: "ast-home-upkeep",
        workspaceId: "ws-home",
        name: "Family Home Maintenance",
        assetType: "PROPERTY",
        depositAmount: "0.00",
        depositLabel: null,
        monthlyRent: null,
        assignedPartyId: null,
        maintenanceCycleMonths: 12,
        nextMaintenanceDueAt: new Date(now + 45 * dayMs),
        leaseRenewalDueAt: null,
        notes: "Annual paint, water motor, and AC servicing tracker",
      },
    ];

    for (const ast of assetDefs) {
      await prisma.assetLease.upsert({
        where: { id: ast.id },
        update: {
          name: ast.name,
          assetType: ast.assetType,
          depositAmount: new Prisma.Decimal(ast.depositAmount),
          depositLabel: ast.depositLabel,
          monthlyRent: ast.monthlyRent ? new Prisma.Decimal(ast.monthlyRent) : null,
          assignedPartyId: ast.assignedPartyId,
          maintenanceCycleMonths: ast.maintenanceCycleMonths,
          nextMaintenanceDueAt: ast.nextMaintenanceDueAt,
          leaseRenewalDueAt: ast.leaseRenewalDueAt,
          notes: ast.notes,
          isActive: true,
          deletedAt: null,
        },
        create: {
          id: ast.id,
          workspaceId: ast.workspaceId,
          name: ast.name,
          assetType: ast.assetType,
          depositAmount: new Prisma.Decimal(ast.depositAmount),
          depositLabel: ast.depositLabel,
          monthlyRent: ast.monthlyRent ? new Prisma.Decimal(ast.monthlyRent) : null,
          assignedPartyId: ast.assignedPartyId,
          maintenanceCycleMonths: ast.maintenanceCycleMonths,
          nextMaintenanceDueAt: ast.nextMaintenanceDueAt,
          leaseRenewalDueAt: ast.leaseRenewalDueAt,
          notes: ast.notes,
          isActive: true,
        },
      });
    }

    const assetEventDefs: Array<{
      id: string;
      workspaceId: string;
      assetLeaseId: string;
      eventType: AssetEventType;
      title: string;
      amount: string;
      occurredAt: Date;
      walletId: string | null;
      notes: string | null;
      createdByUserId: string;
    }> = [
      {
        id: "aev-shop-pagri",
        workspaceId: "ws-main-shop",
        assetLeaseId: "ast-main-shop",
        eventType: "PAGRI_DEPOSIT",
        title: "Initial Shop Pagri Deposit",
        amount: "500000.00",
        occurredAt: new Date(now - 365 * dayMs),
        walletId: null,
        notes: "One-time showroom pagri asset on record",
        createdByUserId: father.id,
      },
      {
        id: "aev-thekedar-renewal",
        workspaceId: "ws-main-shop",
        assetLeaseId: "ast-main-shop",
        eventType: "THEKEDAR_RENEWAL",
        title: "Thekedar Transfer & Renewal Fee",
        amount: "25000.00",
        occurredAt: new Date(now - 90 * dayMs),
        walletId: "wal-shop-father",
        notes: "Market committee renewal fee on thekedar change",
        createdByUserId: father.id,
      },
    ];

    for (const aev of assetEventDefs) {
      const exists = await prisma.assetEvent.findUnique({
        where: { id: aev.id },
        select: { id: true },
      });
      if (!exists) {
        await prisma.assetEvent.create({
          data: {
            id: aev.id,
            workspaceId: aev.workspaceId,
            assetLeaseId: aev.assetLeaseId,
            eventType: aev.eventType,
            title: aev.title,
            amount: new Prisma.Decimal(aev.amount),
            occurredAt: aev.occurredAt,
            walletId: aev.walletId,
            notes: aev.notes,
            createdByUserId: aev.createdByUserId,
          },
        });
      }
    }

    const scheduleDefs: Array<{
      id: string;
      workspaceId: string;
      title: string;
      kind: ScheduleKind;
      cadence: ScheduleCadence;
      estimatedAmount: string;
      isFlexibleEstimate: boolean;
      defaultWalletId: string | null;
      toWalletId: string | null;
      defaultCategoryId: string | null;
      assetLeaseId: string | null;
      nextDueAt: Date;
      reminderLeadDays: number;
      notes: string | null;
    }> = [
      {
        id: "sch-home-wife-daily",
        workspaceId: "ws-home",
        title: "Wife Daily Allowance",
        kind: "TRANSFER",
        cadence: "DAILY",
        estimatedAmount: "1500.00",
        isFlexibleEstimate: true,
        defaultWalletId: "wal-home-box",
        toWalletId: "wal-home-wife",
        defaultCategoryId: homeCats?.get("Daily Pocket Kharcha") ?? null,
        assetLeaseId: null,
        nextDueAt: new Date(now - 2 * 60 * 60 * 1000),
        reminderLeadDays: 0,
        notes: "Daily household allowance transfer",
      },
      {
        id: "sch-home-milk",
        workspaceId: "ws-home",
        title: "Weekly Milk",
        kind: "EXPENSE",
        cadence: "WEEKLY",
        estimatedAmount: "2800.00",
        isFlexibleEstimate: true,
        defaultWalletId: "wal-home-box",
        toWalletId: null,
        defaultCategoryId: homeCats?.get("Weekly Milk") ?? null,
        assetLeaseId: null,
        nextDueAt: new Date(now - 2 * dayMs),
        reminderLeadDays: 1,
        notes: "2L/day x 7 days estimated at Rs. 200/L",
      },
      {
        id: "sch-home-rashan",
        workspaceId: "ws-home",
        title: "Monthly Rashan",
        kind: "EXPENSE",
        cadence: "MONTHLY",
        estimatedAmount: "35000.00",
        isFlexibleEstimate: true,
        defaultWalletId: "wal-home-box",
        toWalletId: null,
        defaultCategoryId: homeCats?.get("Monthly Rashan") ?? null,
        assetLeaseId: null,
        nextDueAt: new Date(now + 9 * dayMs),
        reminderLeadDays: 3,
        notes: "Monthly kitchen groceries & staples",
      },
      {
        id: "sch-home-pampers",
        workspaceId: "ws-home",
        title: "Pampers & Baby Care",
        kind: "EXPENSE",
        cadence: "WEEKLY",
        estimatedAmount: "2400.00",
        isFlexibleEstimate: true,
        defaultWalletId: "wal-home-box",
        toWalletId: null,
        defaultCategoryId: homeCats?.get("Pampers & Kids") ?? null,
        assetLeaseId: null,
        nextDueAt: new Date(now + 3 * dayMs),
        reminderLeadDays: 1,
        notes: "Weekly baby diapers & essentials",
      },
      {
        id: "sch-home-hens",
        workspaceId: "ws-home",
        title: "Hens & Animal Feed",
        kind: "EXPENSE",
        cadence: "WEEKLY",
        estimatedAmount: "1500.00",
        isFlexibleEstimate: true,
        defaultWalletId: "wal-home-box",
        toWalletId: null,
        defaultCategoryId: homeCats?.get("Animals / Hens Feed") ?? null,
        assetLeaseId: null,
        nextDueAt: new Date(now + 4 * dayMs),
        reminderLeadDays: 1,
        notes: "Feed bags from mandi",
      },
      {
        id: "sch-home-gandum",
        workspaceId: "ws-home",
        title: "Yearly Gandum & Rice Stock",
        kind: "EXPENSE",
        cadence: "YEARLY",
        estimatedAmount: "95000.00",
        isFlexibleEstimate: true,
        defaultWalletId: "wal-home-box",
        toWalletId: null,
        defaultCategoryId: homeCats?.get("Yearly Gandum") ?? null,
        assetLeaseId: null,
        nextDueAt: new Date(now + 120 * dayMs),
        reminderLeadDays: 14,
        notes: "Annual wheat & basmati rice harvest purchase",
      },
      {
        id: "sch-shop-rent",
        workspaceId: "ws-main-shop",
        title: "Monthly Shop Rent",
        kind: "EXPENSE",
        cadence: "MONTHLY",
        estimatedAmount: "45000.00",
        isFlexibleEstimate: false,
        defaultWalletId: "wal-shop-father",
        toWalletId: null,
        defaultCategoryId: shopCats?.get("Pagri / Shop Rent") ?? null,
        assetLeaseId: "ast-main-shop",
        nextDueAt: new Date(now + 6 * dayMs),
        reminderLeadDays: 3,
        notes: "Main showroom monthly lease rent",
      },
    ];

    for (const sch of scheduleDefs) {
      await prisma.recurringSchedule.upsert({
        where: { id: sch.id },
        update: {
          title: sch.title,
          kind: sch.kind,
          cadence: sch.cadence,
          estimatedAmount: new Prisma.Decimal(sch.estimatedAmount),
          isFlexibleEstimate: sch.isFlexibleEstimate,
          defaultWalletId: sch.defaultWalletId,
          toWalletId: sch.toWalletId,
          defaultCategoryId: sch.defaultCategoryId,
          assetLeaseId: sch.assetLeaseId,
          nextDueAt: sch.nextDueAt,
          reminderLeadDays: sch.reminderLeadDays,
          notes: sch.notes,
          isActive: true,
          deletedAt: null,
        },
        create: {
          id: sch.id,
          workspaceId: sch.workspaceId,
          title: sch.title,
          kind: sch.kind,
          cadence: sch.cadence,
          estimatedAmount: new Prisma.Decimal(sch.estimatedAmount),
          isFlexibleEstimate: sch.isFlexibleEstimate,
          defaultWalletId: sch.defaultWalletId,
          toWalletId: sch.toWalletId,
          defaultCategoryId: sch.defaultCategoryId,
          assetLeaseId: sch.assetLeaseId,
          nextDueAt: sch.nextDueAt,
          reminderLeadDays: sch.reminderLeadDays,
          notes: sch.notes,
          isActive: true,
        },
      });
    }

    const existingSeedAudit = await prisma.auditLog.findFirst({
      where: {
        tenantId: tenant.id,
        action: "SPRINT5_SEEDED",
      },
    });

    if (!existingSeedAudit) {
      await prisma.auditLog.create({
        data: {
          tenantId: tenant.id,
          workspaceId: "ws-main-shop",
          actorUserId: owner.id,
          action: "SPRINT5_SEEDED",
          entityType: "Tenant",
          entityId: tenant.id,
          metadata: {
            assets: assetDefs.length,
            assetEvents: assetEventDefs.length,
            schedules: scheduleDefs.length,
          },
        },
      });
    }

    // =========================================================================
    // SPRINT 6: GLOBAL INDUSTRY TEMPLATES (Idempotent)
    // =========================================================================
    for (const tpl of DEFAULT_INDUSTRY_TEMPLATES) {
      await prisma.industryTemplate.upsert({
        where: { code: tpl.code },
        update: {
          name: tpl.name,
          description: tpl.description,
          icon: tpl.icon,
          defaultWorkspaceType: tpl.defaultWorkspaceType,
          defaultCategories: tpl.defaultCategories as unknown as Prisma.InputJsonValue,
          isActive: true,
        },
        create: {
          code: tpl.code,
          name: tpl.name,
          description: tpl.description,
          icon: tpl.icon,
          defaultWorkspaceType: tpl.defaultWorkspaceType,
          defaultCategories: tpl.defaultCategories as unknown as Prisma.InputJsonValue,
          isActive: true,
        },
      });
    }

    const existingSprint6Audit = await prisma.auditLog.findFirst({
      where: {
        tenantId: tenant.id,
        action: "SPRINT6_SEEDED",
      },
    });

    if (!existingSprint6Audit) {
      await prisma.auditLog.create({
        data: {
          tenantId: tenant.id,
          workspaceId: null,
          actorUserId: owner.id,
          action: "SPRINT6_SEEDED",
          entityType: "Tenant",
          entityId: tenant.id,
          metadata: {
            templatesSeeded: DEFAULT_INDUSTRY_TEMPLATES.length,
          },
        },
      });
    }

    console.log("Seeded Al-Madina Furniture & Family (Sprint 1–6) successfully.");
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
