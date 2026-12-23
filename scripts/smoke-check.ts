import assert from "node:assert/strict";

// Ensure zero-DB execution even if .env is absent; the driver connects lazily and no queries are run here.
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "mysql://smoke:smoke@localhost:3306/smoke";
}

async function runSmokeChecks() {
  const [
    { Prisma },
    { ROLE_HIERARCHY, hasRolePermission, canManageTargetRole },
    { parseLocalDraft },
    { advanceDueDate, calculateVehiclePnl },
    { toDecimal, toQuantityDecimal, validateTransactionBalance },
    {
      detectImageMimeFromBytes,
      sanitizeMediaFilename,
      sanitizeMediaWorkspaceId,
      validateS3Config,
    },
    { isValidApkMagicBytes },
    { computePartyStatementEntries },
    { escapeCsvCell, parseDateRangeParam },
    { buildWhatsAppUrl, formatPartyKhattaWhatsApp, formatSettlementSlipWhatsApp, formatSalesInvoiceWhatsApp },
    { DICTIONARIES },
    { formatMorningDigestWhatsApp },
    { getWorkspaceUiProfile, normalizeWorkspaceTemplateForType },
    {
      unitCodePrefixForWorkspace,
      calculateProportionalBulkCogs,
      isSyntheticCogsAdjustment,
      serializeUnitSummary,
    },
    { calculateInvoiceTotals, computeUnitVoidRestoration },
    { checkPlanLimit },
    { formatBudgetNudgeCopy },
    { resolveHybridFixedAmount },
    { isAiEnabled },
    { getPktMonthWindow, getPktStartOfDay, formatPktDateIso, formatPktDateCompact },
    { checkRateLimit, resetRateLimitKey },
    {
      DEFAULT_PLAN_CONFIGS,
      resolveEffectivePlan,
      calculateSubscriptionPeriod,
      defaultSpaceNameForTemplate,
      detectSpaceNameMismatch,
    },
  ] = await Promise.all([
    import("../src/generated/prisma/client"),
    import("../src/lib/rbac"),
    import("../src/lib/local-draft-parser"),
    import("../src/lib/schedules"),
    import("../src/lib/ledger"),
    import("../src/lib/storage"),
    import("../src/lib/releases"),
    import("../src/lib/khatta"),
    import("../src/lib/reports"),
    import("../src/lib/whatsapp-share"),
    import("../src/lib/i18n"),
    import("../src/lib/digest"),
    import("../src/lib/workspace-modules"),
    import("../src/lib/units"),
    import("../src/lib/invoices"),
    import("../src/lib/plan-limits"),
    import("../src/lib/nudges"),
    import("../src/lib/agreements"),
    import("../src/lib/features"),
    import("../src/lib/pkt-time"),
    import("../src/lib/rate-limit"),
    import("../src/lib/billing-helpers"),
  ]);

  let passed = 0;
  const check = (name: string, fn: () => void) => {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  };

  console.log("Running HisaabFlow Sprint 6 zero-DB smoke checks...\n");

  // 1. RBAC Hierarchy & Permissions
  check("RBAC hierarchy ordering (PRIMARY_OWNER > CO_OWNER > MANAGER > CUSTODIAN > CONTRIBUTOR)", () => {
    assert.ok(ROLE_HIERARCHY.PRIMARY_OWNER > ROLE_HIERARCHY.CO_OWNER);
    assert.ok(ROLE_HIERARCHY.CO_OWNER > ROLE_HIERARCHY.PARTNER);
    assert.ok(ROLE_HIERARCHY.PARTNER > ROLE_HIERARCHY.MANAGER);
    assert.ok(ROLE_HIERARCHY.MANAGER > ROLE_HIERARCHY.SALESMAN);
    assert.ok(ROLE_HIERARCHY.SALESMAN > ROLE_HIERARCHY.CUSTODIAN);
    assert.ok(ROLE_HIERARCHY.CUSTODIAN > ROLE_HIERARCHY.CONTRIBUTOR);
  });

  check("PRIMARY_OWNER override & CO_OWNER/PARTNER canViewProfit enforcement", () => {
    assert.equal(hasRolePermission("PRIMARY_OWNER", "workspace:override", false), true);
    assert.equal(hasRolePermission("PRIMARY_OWNER", "profit:view", false), true);
    assert.equal(hasRolePermission("CO_OWNER", "profit:view", true), true);
    assert.equal(hasRolePermission("CO_OWNER", "profit:view", false), false);
    assert.equal(hasRolePermission("PARTNER", "profit:view", false), false);
    assert.equal(hasRolePermission("CUSTODIAN", "ledger:write", true), false);
    assert.equal(hasRolePermission("CUSTODIAN", "wallet:own_transfers", false), true);
    assert.equal(hasRolePermission("CONTRIBUTOR", "worklog:submit", false), true);
    assert.equal(hasRolePermission("CONTRIBUTOR", "approvals:review", true), false);
  });

  check("Role management boundaries (canManageTargetRole)", () => {
    assert.equal(canManageTargetRole("PRIMARY_OWNER", "CO_OWNER"), true);
    assert.equal(canManageTargetRole("CO_OWNER", "PRIMARY_OWNER"), false);
    assert.equal(canManageTargetRole("CO_OWNER", "MANAGER"), true);
    assert.equal(canManageTargetRole("MANAGER", "CONTRIBUTOR"), false);
  });

  // 2. Roman-Urdu & English Local Draft Parser
  const mockCtx = {
    wallets: [
      { id: "w-father", name: "Father Cash" },
      { id: "w-brother", name: "Brother Cash" },
      { id: "w-home", name: "Home Cash Box" },
    ],
    parties: [
      { id: "p-rafiq", name: "Ustad Rafiq (Polish Team)", type: "WORKER" },
      { id: "p-tariq", name: "Haji Tariq (Customer)", type: "CUSTOMER" },
    ],
    categories: [
      { id: "c-sale", name: "Furniture Sale", kind: "INCOME" },
      { id: "c-kharcha", name: "Worker Kharcha", kind: "KHARCHA" },
      { id: "c-milk", name: "Weekly Milk", kind: "EXPENSE" },
    ],
  };

  check('Local parser: "Rafiq ko 2000 kharcha diya"', () => {
    const draft = parseLocalDraft("Rafiq ko 2000 kharcha diya", mockCtx);
    assert.equal(draft.kind, "ADVANCE_KHARCHA");
    assert.equal(draft.totalAmount, "2000.00");
    assert.equal(draft.partyId, "p-rafiq");
    assert.equal(draft.categoryId, "c-kharcha");
    assert.equal(draft.source, "smart-local");
  });

  check('Local parser: "Weekly milk 2.8k"', () => {
    const draft = parseLocalDraft("Weekly milk 2.8k", mockCtx);
    assert.equal(draft.kind, "EXPENSE");
    assert.equal(draft.totalAmount, "2800.00");
    assert.equal(draft.categoryId, "c-milk");
  });

  check('Local parser: "Sold wardrobe 42,000"', () => {
    const draft = parseLocalDraft("Sold wardrobe 42,000", mockCtx);
    assert.equal(draft.kind, "INCOME");
    assert.equal(draft.totalAmount, "42000.00");
    assert.equal(draft.categoryId, "c-sale");
  });

  // 3. Recurring Schedule Next-Due-Date Calculations
  const refNow = new Date("2026-06-15T10:00:00.000Z");

  check("Schedule cadence: DAILY (+1 day)", () => {
    const next = advanceDueDate(refNow, "DAILY", null, refNow);
    assert.equal(next.toISOString().slice(0, 10), "2026-06-16");
  });

  check("Schedule cadence: WEEKLY (+7 days)", () => {
    const next = advanceDueDate(refNow, "WEEKLY", null, refNow);
    assert.equal(next.toISOString().slice(0, 10), "2026-06-22");
  });

  check("Schedule cadence: MONTHLY (+1 month)", () => {
    const next = advanceDueDate(refNow, "MONTHLY", null, refNow);
    assert.equal(next.toISOString().slice(0, 10), "2026-07-15");
  });

  check("Schedule cadence: YEARLY (+1 year)", () => {
    const next = advanceDueDate(refNow, "YEARLY", null, refNow);
    assert.equal(next.toISOString().slice(0, 10), "2027-06-15");
  });

  check("Schedule cadence: CUSTOM_DAYS (+10 days)", () => {
    const next = advanceDueDate(refNow, "CUSTOM_DAYS", 10, refNow);
    assert.equal(next.toISOString().slice(0, 10), "2026-06-25");
  });

  // 4. Accounting Balance & Split Integrity Regressions
  check("Double-entry validator blocks under-split, over-split, and inverted signs", () => {
    const d1000 = new Prisma.Decimal("1000.00");
    assert.throws(() =>
      validateTransactionBalance("EXPENSE", d1000, [
        { walletId: "w1", partyId: null, amountDelta: new Prisma.Decimal("-600.00") },
      ])
    );
    assert.throws(() =>
      validateTransactionBalance("EXPENSE", d1000, [
        { walletId: "w1", partyId: null, amountDelta: new Prisma.Decimal("-900.00") },
        { walletId: "w2", partyId: null, amountDelta: new Prisma.Decimal("-600.00") },
      ])
    );
    assert.throws(() =>
      validateTransactionBalance("EXPENSE", d1000, [
        { walletId: "w1", partyId: null, amountDelta: new Prisma.Decimal("1000.00") },
      ])
    );
    // Valid split sale (wallet + customer receivable)
    validateTransactionBalance("INCOME", d1000, [
      { walletId: "w1", partyId: null, amountDelta: new Prisma.Decimal("600.00") },
      { walletId: null, partyId: "p1", amountDelta: new Prisma.Decimal("400.00") },
    ]);
    // Valid kharcha (wallet outflow + party advance)
    validateTransactionBalance("ADVANCE_KHARCHA", d1000, [
      { walletId: "w1", partyId: null, amountDelta: new Prisma.Decimal("-1000.00") },
      { walletId: null, partyId: "p1", amountDelta: new Prisma.Decimal("1000.00") },
    ]);
  });

  check("toDecimal enforces Decimal(14,2) range ceiling", () => {
    assert.equal(toDecimal("1250.75").toFixed(2), "1250.75");
    assert.throws(() => toDecimal("99999999999999"));
  });

  // 5. Magic-Byte Image Upload Validation Regression
  check("detectImageMimeFromBytes rejects spoofed text & accepts PNG/JPEG/WebP signatures", () => {
    const spoofed = new TextEncoder().encode("THIS IS NOT A PNG FILE");
    assert.equal(detectImageMimeFromBytes(spoofed), null);
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.equal(detectImageMimeFromBytes(pngHeader), "image/png");
    const jpgHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    assert.equal(detectImageMimeFromBytes(jpgHeader), "image/jpeg");
    const webpHeader = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    assert.equal(detectImageMimeFromBytes(webpHeader), "image/webp");
  });

  // 6. Sprint 7: Khatta Running Balance, CSV Formula Escaping & WhatsApp Formatting
  check("Khatta running-balance Decimal math computes opening, debits, credits & closing", () => {
    const computed = computePartyStatementEntries(new Prisma.Decimal("-5000.00"), [
      {
        id: "l1",
        transactionId: "t1",
        occurredAt: new Date("2026-06-01T10:00:00.000Z"),
        title: "Daily Kharcha",
        kind: "ADVANCE_KHARCHA",
        lineNote: "Advance",
        unitCode: null,
        amountDelta: new Prisma.Decimal("2000.00"),
      },
      {
        id: "l2",
        transactionId: "t2",
        occurredAt: new Date("2026-06-02T10:00:00.000Z"),
        title: "Polish FUR-101",
        kind: "EXPENSE",
        lineNote: null,
        unitCode: "FUR-101",
        amountDelta: new Prisma.Decimal("-4500.00"),
      },
    ]);
    assert.equal(computed.totalDebits.toFixed(2), "2000.00");
    assert.equal(computed.totalCredits.toFixed(2), "4500.00");
    assert.equal(computed.entries[0].runningBalance, "-3000.00");
    assert.equal(computed.entries[1].runningBalance, "-7500.00");
    assert.equal(computed.closingBalance.toFixed(2), "-7500.00");
  });

  check("CSV escapeCsvCell neutralizes Excel formula injection (=, +, -, @) & quotes commas", () => {
    assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
    assert.equal(escapeCsvCell("+1+2"), "'+1+2");
    assert.equal(escapeCsvCell("-500"), "'-500");
    assert.equal(escapeCsvCell("@SUM(A1)"), "'@SUM(A1)");
    assert.equal(escapeCsvCell('Wardrobe, "Sheesham"'), '"Wardrobe, ""Sheesham"""');
  });

  check("WhatsApp Khatta & Settlement Slip formatters produce clean links and summaries", () => {
    const khattaText = formatPartyKhattaWhatsApp({
      workspaceName: "Main Furniture Shop",
      partyName: "Ustad Rafiq",
      closingBalance: "-7500.00",
      entries: [],
    });
    assert.ok(khattaText.includes("Main Furniture Shop"));
    assert.ok(khattaText.includes("Dena Hai"));
    assert.ok(khattaText.includes("7,500"));
    const waUrl = buildWhatsAppUrl("0300-1110004", khattaText);
    assert.ok(waUrl.startsWith("https://wa.me/923001110004?text="));

    const slipText = formatSettlementSlipWhatsApp({
      workspaceName: "Main Furniture Shop",
      partyName: "Ustad Rafiq",
      approvedLogsTotal: "12000.00",
      kharchaDeducted: "4500.00",
      netPaidAmount: "7500.00",
      direction: "WORKSPACE_PAID_PARTY",
      settledAt: "2026-06-15T10:00:00.000Z",
    });
    assert.ok(slipText.includes("12,000"));
    assert.ok(slipText.includes("4,500"));
    assert.ok(slipText.includes("7,500"));
  });

  // 7. Sprint 8: i18n Key Parity, S3 Config Validator & EN/UR Morning Digest
  check("i18n EN and UR dictionaries have 100% key parity and non-empty translations", () => {
    const enKeys = Object.keys(DICTIONARIES.en).sort();
    const urKeys = Object.keys(DICTIONARIES.ur).sort();
    assert.deepEqual(urKeys, enKeys);
    for (const k of enKeys) {
      const key = k as keyof typeof DICTIONARIES.en;
      assert.ok(DICTIONARIES.en[key].trim().length > 0, `Empty EN key: ${k}`);
      assert.ok(DICTIONARIES.ur[key].trim().length > 0, `Empty UR key: ${k}`);
    }
  });

  check("validateS3Config flags missing env vars and accepts complete R2/S3 config", () => {
    const bad = validateS3Config({});
    assert.equal(bad.ok, false);
    if (!bad.ok) {
      assert.ok(bad.missing.includes("S3_ENDPOINT"));
      assert.ok(bad.missing.includes("S3_BUCKET"));
    }

    const good = validateS3Config({
      S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com",
      S3_BUCKET: "hisaabflow-media",
      S3_ACCESS_KEY_ID: "key-123",
      S3_SECRET_ACCESS_KEY: "secret-456",
      S3_PUBLIC_BASE_URL: "https://cdn.hisaabflow.com/",
    });
    assert.equal(good.ok, true);
    if (good.ok) {
      assert.equal(good.config.region, "auto");
      assert.equal(good.config.publicBaseUrl, "https://cdn.hisaabflow.com");
    }
  });

  check("formatMorningDigestWhatsApp produces clean EN and UR summaries", () => {
    const base = {
      workspaceId: "ws-1",
      workspaceName: "Main Furniture Shop",
      currency: "PKR",
      generatedAt: "2026-06-15T08:00:00.000Z",
      cashOnHand: "120000.00",
      toReceiveTotal: "15000.00",
      toPayTotal: "45000.00",
      dueSchedulesCount: 1,
      dueSchedules: [{ title: "Weekly Milk", estimatedAmount: "2800.00", overdueDays: 2 }],
      pendingApprovalsCount: 2,
      lowStockCount: 1,
      lowStockItems: [{ code: "RAW-201", title: "Brass Nails", quantity: "2.00", unitOfMeasure: "kg" }],
      topReceivables: [{ name: "Haji Tariq", amount: "15000.00" }],
      topPayables: [{ name: "Master Foam", amount: "40000.00" }],
    };
    const enText = formatMorningDigestWhatsApp({ ...base, locale: "en" });
    const urText = formatMorningDigestWhatsApp({ ...base, locale: "ur" });
    assert.ok(enText.includes("Morning Digest"));
    assert.ok(enText.includes("120,000"));
    assert.ok(enText.includes("Weekly Milk"));
    assert.ok(urText.includes("صبح کی رپورٹ"));
    assert.ok(urText.includes("دستیاب کیش"));
    assert.ok(urText.includes("RAW-201"));
  });

  // 8. Sprint 9: Media Path-Traversal Sanitization & APK Magic-Byte Guard
  check("Media path sanitizers block traversal (../, /, \\) & invalid extensions", () => {
    assert.equal(sanitizeMediaWorkspaceId("../etc"), null);
    assert.equal(sanitizeMediaWorkspaceId("ws/evil"), null);
    assert.equal(sanitizeMediaWorkspaceId("ws\\evil"), null);
    assert.equal(sanitizeMediaWorkspaceId("ws-main-shop"), "ws-main-shop");

    assert.equal(sanitizeMediaFilename("../../.env"), null);
    assert.equal(sanitizeMediaFilename("evil.sh"), null);
    assert.equal(sanitizeMediaFilename("sub/photo.webp"), null);
    assert.equal(
      sanitizeMediaFilename("a1b2c3d4-1234-5678-90ab-cdef12345678.webp"),
      "a1b2c3d4-1234-5678-90ab-cdef12345678.webp"
    );
  });

  check("isValidApkMagicBytes requires ZIP PK\\x03\\x04 header and rejects spoofed files", () => {
    assert.equal(isValidApkMagicBytes(new TextEncoder().encode("NOT AN APK")), false);
    assert.equal(
      isValidApkMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])),
      false
    );
    assert.equal(
      isValidApkMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])),
      true
    );
  });

  // 9. Sprint 10: Adaptive Space Module Presets, Overrides & Grouping
  check("getWorkspaceUiProfile resolves smart defaults and custom module overrides cleanly", () => {
    const shop = getWorkspaceUiProfile({
      type: "BUSINESS",
      template: "FURNITURE_SHOP",
      enabledModules: null,
    });
    assert.equal(shop.group, "BUSINESS");
    assert.deepEqual(shop.modules, {
      units: true,
      agreements: true,
      schedules: true,
      assets: true,
    });
    assert.equal(shop.hideGiveKharcha, false);

    const retail = getWorkspaceUiProfile({
      type: "BUSINESS",
      template: "RETAIL_GENERAL",
      enabledModules: null,
    });
    assert.deepEqual(retail.modules, {
      units: true,
      agreements: false,
      schedules: true,
      assets: false,
    });

    const home = getWorkspaceUiProfile({
      type: "HOME",
      template: "HOME_HOUSEHOLD",
      enabledModules: null,
    });
    assert.equal(home.group, "LIFE");
    assert.deepEqual(home.modules, {
      units: false,
      agreements: false,
      schedules: true,
      assets: true,
    });
    assert.equal(home.hideGiveKharcha, true);
    assert.equal(home.peopleLabelKey, "space.labelFamilyVendors");
    assert.equal(home.planLabelKey, "space.labelBillsUpkeep");

    const personal = getWorkspaceUiProfile({
      type: "PERSONAL",
      template: "CUSTOM",
      enabledModules: null,
    });
    assert.equal(personal.group, "LIFE");
    assert.deepEqual(personal.modules, {
      units: false,
      agreements: false,
      schedules: true,
      assets: false,
    });
    assert.equal(personal.hideGiveKharcha, true);
    assert.equal(personal.peopleLabelKey, "space.labelBorrowLend");

    const homeCustom = getWorkspaceUiProfile({
      type: "HOME",
      template: "HOME_HOUSEHOLD",
      enabledModules: { units: true, agreements: false, schedules: true, assets: true },
    });
    assert.equal(homeCustom.modules.units, true);
    assert.equal(homeCustom.modules.agreements, false);

    // BUSINESS / BRANCH / GODOWN must NEVER fall back to HOME_HOUSEHOLD copy or lose business filters
    // even if template is HOME_HOUSEHOLD or units/agreements are toggled off.
    const businessWithHomeTemplate = getWorkspaceUiProfile({
      type: "BUSINESS",
      template: "HOME_HOUSEHOLD",
      enabledModules: null,
    });
    assert.equal(businessWithHomeTemplate.group, "BUSINESS");
    assert.equal(businessWithHomeTemplate.hideGiveKharcha, false);
    assert.equal(businessWithHomeTemplate.peopleLabelKey, "nav.people");
    assert.equal(businessWithHomeTemplate.planLabelKey, "nav.plan");
    assert.equal(businessWithHomeTemplate.planShortLabelKey, "nav.planShort");
    assert.equal(businessWithHomeTemplate.accent.badgeBg, "bg-cobalt");

    const branchModulesOff = getWorkspaceUiProfile({
      type: "BRANCH",
      template: "FURNITURE_SHOP",
      enabledModules: { units: false, agreements: false, schedules: true, assets: true },
    });
    assert.equal(branchModulesOff.group, "BUSINESS");
    assert.equal(branchModulesOff.hideGiveKharcha, false);
    assert.equal(branchModulesOff.peopleLabelKey, "nav.people");
    assert.equal(branchModulesOff.planLabelKey, "nav.plan");

    const godownWithHomeTemplate = getWorkspaceUiProfile({
      type: "GODOWN",
      template: "HOME_HOUSEHOLD",
      enabledModules: { units: false, agreements: false, schedules: true, assets: false },
    });
    assert.equal(godownWithHomeTemplate.group, "BUSINESS");
    assert.equal(godownWithHomeTemplate.hideGiveKharcha, false);
    assert.equal(godownWithHomeTemplate.accent.badgeBg, "bg-amber-pop");

    // Type/template pairing normalization prevents accidental BUSINESS + HOME_HOUSEHOLD creation
    assert.equal(
      normalizeWorkspaceTemplateForType("BUSINESS", "HOME_HOUSEHOLD"),
      "RETAIL_GENERAL"
    );
    assert.equal(
      normalizeWorkspaceTemplateForType("GODOWN", "HOME_HOUSEHOLD"),
      "WORKSHOP_FLEET"
    );
    assert.equal(
      normalizeWorkspaceTemplateForType("HOME", "FURNITURE_SHOP"),
      "HOME_HOUSEHOLD"
    );
    assert.equal(
      normalizeWorkspaceTemplateForType("PERSONAL", "HOME_HOUSEHOLD"),
      "CUSTOM"
    );
    assert.equal(
      normalizeWorkspaceTemplateForType("BUSINESS", "CUSTOM"),
      "CUSTOM"
    );
  });

  // 10. Multi-Persona Audit Regression Checks: Retail STK prefix & Settlement Prior Balance
  check("unitCodePrefixForWorkspace uses STK for retail/custom and FUR only for furniture/workshop", () => {
    assert.equal(unitCodePrefixForWorkspace("STOCK", "RETAIL_GENERAL"), "STK");
    assert.equal(unitCodePrefixForWorkspace("STOCK", "CUSTOM"), "STK");
    assert.equal(unitCodePrefixForWorkspace("REFURBISH", "FURNITURE_SHOP"), "FUR");
    assert.equal(unitCodePrefixForWorkspace("RAW_MATERIAL", "RETAIL_GENERAL"), "RAW");
    assert.equal(unitCodePrefixForWorkspace("PASS_THROUGH", "FURNITURE_SHOP"), "PTB");
  });

  check("formatSettlementSlipWhatsApp includes prior carried balance when net differs from current logs", () => {
    const slip = formatSettlementSlipWhatsApp({
      workspaceName: "Main Furniture Shop",
      partyName: "Ustad Rafiq",
      approvedLogsTotal: "4500.00",
      kharchaDeducted: "0.00",
      netPaidAmount: "9650.00",
      direction: "WORKSPACE_PAID_PARTY",
      settledAt: "2026-12-22T10:00:00.000Z",
    });
    assert.ok(slip.includes("Previous Carried Balance"));
    assert.ok(slip.includes("5,150"));
    assert.ok(slip.includes("9,650"));
  });

  // 11. Sprint 11: Proportional Bulk COGS, Multi-Item Invoice Math, Plan Limits & WhatsApp Invoice Formatter
  check("calculateProportionalBulkCogs allocates exact per-unit COGS on partial bulk stock sales", () => {
    const cogs1 = calculateProportionalBulkCogs(
      new Prisma.Decimal("70000.00"),
      new Prisma.Decimal("10"),
      new Prisma.Decimal("1")
    );
    assert.equal(cogs1.toFixed(2), "7000.00");

    const cogs2 = calculateProportionalBulkCogs(
      new Prisma.Decimal("63000.00"),
      new Prisma.Decimal("9"),
      new Prisma.Decimal("3")
    );
    assert.equal(cogs2.toFixed(2), "21000.00");

    const fullDeplete = calculateProportionalBulkCogs(
      new Prisma.Decimal("42000.00"),
      new Prisma.Decimal("6"),
      new Prisma.Decimal("6")
    );
    assert.equal(fullDeplete.toFixed(2), "42000.00");
  });

  check("calculateInvoiceTotals computes subtotal, discount, paid, due & blocks invalid discount", () => {
    const totals = calculateInvoiceTotals(
      [
        { quantity: new Prisma.Decimal("2"), unitPrice: new Prisma.Decimal("8500") },
        { quantity: new Prisma.Decimal("1"), unitPrice: new Prisma.Decimal("3000") },
      ],
      new Prisma.Decimal("1000"),
      new Prisma.Decimal("15000")
    );
    assert.equal(totals.subtotal.toFixed(2), "20000.00");
    assert.equal(totals.totalAmount.toFixed(2), "19000.00");
    assert.equal(totals.dueAmount.toFixed(2), "4000.00");

    assert.throws(() =>
      calculateInvoiceTotals(
        [{ quantity: new Prisma.Decimal("1"), unitPrice: new Prisma.Decimal("500") }],
        new Prisma.Decimal("600"),
        new Prisma.Decimal("0")
      )
    );
  });

  check("checkPlanLimit enforces FREE/PRO/ENTERPRISE workspace and member caps", () => {
    assert.equal(checkPlanLimit("FREE", "workspaces", 1).allowed, true);
    assert.equal(checkPlanLimit("FREE", "workspaces", 2).allowed, false);
    assert.equal(checkPlanLimit("FREE", "members", 4).allowed, false);
    assert.equal(checkPlanLimit("PRO", "workspaces", 9).allowed, true);
    assert.equal(checkPlanLimit("PRO", "members", 25).allowed, false);
    assert.equal(checkPlanLimit("ENTERPRISE", "workspaces", 500).allowed, true);
  });

  check("formatSalesInvoiceWhatsApp produces itemized receipt with discount and balance due", () => {
    const text = formatSalesInvoiceWhatsApp({
      workspaceName: "Bilal Mart",
      invoiceNumber: "INV-0001",
      issuedAt: "2026-12-22T10:00:00.000Z",
      customerName: "Imran Store",
      items: [
        { description: "Sugar 50kg Bag", quantity: "2", unitPrice: "8500", lineTotal: "17000" },
        { description: "Cooking Oil 5L", quantity: "1", unitPrice: "3000", lineTotal: "3000" },
      ],
      subtotal: "20000",
      discountAmount: "1000",
      totalAmount: "19000",
      paidAmount: "15000",
      dueAmount: "4000",
    });
    assert.ok(text.includes("INV-0001"));
    assert.ok(text.includes("Bilal Mart"));
    assert.ok(text.includes("Discount: -Rs. 1,000"));
    assert.ok(text.includes("Balance Due (Baqaya): Rs. 4,000"));
  });

  // 12. Sprint 12: Urdu Localized Smart Nudge Copy
  check("formatBudgetNudgeCopy produces accurate EN and UR alert strings", () => {
    const en = formatBudgetNudgeCopy("en", {
      categoryName: "Monthly Rashan",
      status: "WARNING",
      pctUsed: 88,
      actualSpent: "35000.00",
      monthlyLimit: "40000.00",
    });
    const ur = formatBudgetNudgeCopy("ur", {
      categoryName: "Monthly Rashan",
      status: "EXCEEDED",
      pctUsed: 105,
      actualSpent: "42000.00",
      monthlyLimit: "40000.00",
    });
    assert.ok(en.title.includes("88%"));
    assert.ok(en.subtitle.includes("35,000"));
    assert.ok(ur.title.includes("تجاوز"));
    assert.ok(ur.subtitle.includes("42,000"));
  });

  // 13. Sprint 13: Zero-AI Flag, Per-Vehicle P&L, Hybrid Partnership & Invoice Void Restoration
  check("isAiEnabled defaults to false and activates only when ENABLE_AI or NEXT_PUBLIC_ENABLE_AI is true", () => {
    assert.equal(isAiEnabled({}), false);
    assert.equal(isAiEnabled({ ENABLE_AI: "false" }), false);
    assert.equal(isAiEnabled({ ENABLE_AI: "true" }), true);
    assert.equal(isAiEnabled({ NEXT_PUBLIC_ENABLE_AI: "true" }), true);
  });

  check("calculateVehiclePnl computes driver income minus operating fuel/repair events (excluding capital deposit)", () => {
    const pnl = calculateVehiclePnl(
      [
        { agreementId: "ag-1", direction: "PARTY_OWES_WORKSPACE", payableAmount: new Prisma.Decimal("18000") },
        { agreementId: "ag-1", direction: "PARTY_OWES_WORKSPACE", payableAmount: new Prisma.Decimal("7000") },
      ],
      [
        { eventType: "PAGRI_DEPOSIT", amount: new Prisma.Decimal("250000") }, // capital purchase excluded
        { eventType: "MAINTENANCE", amount: new Prisma.Decimal("4500") },
        { eventType: "OTHER", amount: new Prisma.Decimal("1500") },
      ],
      [{ id: "ag-1", title: "Loader Rickshaw #1", partyName: "Akram Driver", settlementCycle: "DAILY", rateType: "PERCENT_PROFIT" }]
    );
    assert.equal(pnl.driverIncomeTotal, "25000.00");
    assert.equal(pnl.vehicleExpenseTotal, "6000.00");
    assert.equal(pnl.netVehicleProfit, "19000.00");
    assert.equal(pnl.linkedAgreements[0].approvedLogCount, 2);
  });

  check("resolveHybridFixedAmount sums rent + extraFixed & WhatsApp slip itemizes EN/UR breakdown", () => {
    const res = resolveHybridFixedAmount({
      rentComponent: new Prisma.Decimal("45000"),
      extraFixedComponent: new Prisma.Decimal("20000"),
      fixedAmount: null,
    });
    assert.equal(res.rentComponent?.toFixed(2), "45000.00");
    assert.equal(res.extraFixedComponent?.toFixed(2), "20000.00");
    assert.equal(res.fixedAmount?.toFixed(2), "65000.00");

    const slipEn = formatSettlementSlipWhatsApp({
      workspaceName: "Main Shop",
      partyName: "Haji Saleem",
      approvedLogsTotal: "105000.00",
      kharchaDeducted: "0.00",
      netPaidAmount: "105000.00",
      rentComponent: "45000.00",
      extraFixedComponent: "20000.00",
      profitSharePct: "50.00",
      locale: "en",
      direction: "PARTY_PAID_WORKSPACE",
      settledAt: "2026-12-23T10:00:00.000Z",
    });
    assert.ok(slipEn.includes("Shop Rent: Rs. 45,000"));
    assert.ok(slipEn.includes("Extra Fixed Amount: Rs. 20,000"));
    assert.ok(slipEn.includes("Profit Share (50%): Rs. 40,000"));

    const slipUr = formatSettlementSlipWhatsApp({
      workspaceName: "Main Shop",
      partyName: "Haji Saleem",
      approvedLogsTotal: "105000.00",
      kharchaDeducted: "0.00",
      netPaidAmount: "105000.00",
      rentComponent: "45000.00",
      extraFixedComponent: "20000.00",
      profitSharePct: "50.00",
      locale: "ur",
      direction: "PARTY_PAID_WORKSPACE",
      settledAt: "2026-12-23T10:00:00.000Z",
    });
    assert.ok(slipUr.includes("دکان کرایہ حصہ"));
    assert.ok(slipUr.includes("اضافی مقررہ رقم"));
    assert.ok(slipUr.includes("منافع کا حصہ (50%)"));
  });

  check("computeUnitVoidRestoration restores STOCK qty and reverts SOLD REFURBISH/PASS_THROUGH statuses", () => {
    const stockRestore = computeUnitVoidRestoration({
      mode: "STOCK",
      currentStatus: "READY",
      currentQuantity: new Prisma.Decimal("8"),
      currentActualSalePrice: new Prisma.Decimal("37000"),
      itemQuantity: new Prisma.Decimal("2"),
      itemLineTotal: new Prisma.Decimal("37000"),
    });
    assert.equal(stockRestore.nextQuantity.toFixed(2), "10.00");
    assert.equal(stockRestore.nextStatus, "READY");
    assert.equal(stockRestore.nextActualSalePrice, null);

    const ptRestore = computeUnitVoidRestoration({
      mode: "PASS_THROUGH",
      currentStatus: "SOLD",
      currentQuantity: new Prisma.Decimal("0"),
      currentActualSalePrice: new Prisma.Decimal("24000"),
      itemQuantity: new Prisma.Decimal("1"),
      itemLineTotal: new Prisma.Decimal("24000"),
    });
    assert.equal(ptRestore.nextQuantity.toFixed(2), "1.00");
    assert.equal(ptRestore.nextStatus, "BOOKED");
    assert.equal(ptRestore.clearSoldAt, true);
  });

  // 14. Sprint 14: Adversarial Regression Checks (PKT Time, 2-Decimal Precision, Chained COGS Void)
  check("PKT (UTC+5) month and day boundaries classify 2026-12-31T20:30Z into January 2027", () => {
    const lateNightPkt = new Date("2026-12-31T20:30:00.000Z"); // 2027-01-01 01:30 PKT
    const dec = getPktMonthWindow(lateNightPkt, "2026-12");
    const jan = getPktMonthWindow(lateNightPkt, "2027-01");
    assert.equal(dec.start.toISOString(), "2026-11-30T19:00:00.000Z");
    assert.equal(dec.end.toISOString(), "2026-12-31T19:00:00.000Z");
    assert.equal(jan.start.toISOString(), "2026-12-31T19:00:00.000Z");
    assert.equal(lateNightPkt >= dec.start && lateNightPkt < dec.end, false);
    assert.equal(lateNightPkt >= jan.start && lateNightPkt < jan.end, true);

    const startOfDay = getPktStartOfDay(lateNightPkt);
    assert.equal(startOfDay.toISOString(), "2026-12-31T19:00:00.000Z");

    const parsedFrom = parseDateRangeParam("2027-01-01", false);
    const parsedTo = parseDateRangeParam("2027-01-01", true);
    assert.equal(parsedFrom?.toISOString(), "2026-12-31T19:00:00.000Z");
    assert.equal(parsedTo?.toISOString(), "2027-01-01T18:59:59.999Z");
  });

  check("toDecimal rejects >2 decimal places while toQuantityDecimal allows up to 3 decimals", () => {
    assert.equal(toDecimal("1250.75").toFixed(2), "1250.75");
    assert.throws(() => toDecimal("100.555"));
    assert.throws(() => toDecimal("NaN"));
    assert.equal(toQuantityDecimal("1.255").toFixed(3), "1.255");
    assert.throws(() => toQuantityDecimal("1.2555"));
  });

  check("serializeUnitSummary excludes COGS restored rows from grossCost & netProfit after out-of-order void", () => {
    assert.equal(isSyntheticCogsAdjustment("COGS allocated (INV-0001: 1.00 pcs)"), true);
    assert.equal(isSyntheticCogsAdjustment("COGS restored (Void INV-0001)"), true);
    assert.equal(isSyntheticCogsAdjustment("Initial purchase cost"), false);

    const summary = serializeUnitSummary(
      {
        id: "u-1",
        workspaceId: "ws-1",
        code: "STK-101",
        title: "3-for-1000 Lot",
        description: null,
        mode: "STOCK",
        status: "SOLD",
        quantity: new Prisma.Decimal("0"),
        unitOfMeasure: "pcs",
        lowStockThreshold: null,
        supplierPartyId: null,
        supplierParty: null,
        customerPartyId: null,
        customerParty: null,
        expectedSalePrice: new Prisma.Decimal("500"),
        actualSalePrice: new Prisma.Decimal("1500"),
        soldAt: new Date("2026-12-23T06:00:00.000Z"),
        deletedAt: null,
        createdAt: new Date("2026-12-23T05:00:00.000Z"),
        updatedAt: new Date("2026-12-23T06:00:00.000Z"),
        costs: [
          { amount: new Prisma.Decimal("1000.00"), label: "3 pcs lot" },
          { amount: new Prisma.Decimal("-333.33"), label: "COGS allocated (INV-0001: 1.00 pcs)" },
          { amount: new Prisma.Decimal("-333.34"), label: "COGS allocated (INV-0002: 1.00 pcs)" },
          { amount: new Prisma.Decimal("333.33"), label: "COGS restored (Void INV-0001)" },
        ],
      },
      null,
      true
    );
    assert.equal(summary.totalCost, "1000.00");
    assert.equal(summary.netProfit, "500.00");
    assert.equal(summary.costLayerCount, 1);
  });

  // 15. Sprint 15: Sliding-Window Rate Limiter & Deterministic PKT Date Formatters
  check("checkRateLimit enforces maxAttempts threshold, returns retryAfterSeconds, and resets cleanly", () => {
    const k = "smoke-login-test";
    resetRateLimitKey(k);
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 6; i += 1) {
      const res = checkRateLimit({ key: k, maxAttempts: 6, windowMs: 60_000, now: t0 + i * 1000 });
      assert.equal(res.allowed, true);
    }
    const blocked = checkRateLimit({ key: k, maxAttempts: 6, windowMs: 60_000, now: t0 + 10_000 });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    const afterWindow = checkRateLimit({ key: k, maxAttempts: 6, windowMs: 60_000, now: t0 + 61_000 });
    assert.equal(afterWindow.allowed, true);
    resetRateLimitKey(k);
  });

  check("formatPktDateIso and formatPktDateCompact format UTC midnight crossings in PKT (UTC+5)", () => {
    assert.equal(formatPktDateIso("2026-12-31T20:30:00.000Z"), "2027-01-01");
    assert.equal(formatPktDateIso("2026-12-22T19:30:00.000Z"), "2026-12-23");
    assert.equal(formatPktDateCompact("2026-12-31T20:30:00.000Z"), "01 Jan 2027");
    assert.equal(formatPktDateCompact("2026-12-22T19:30:00.000Z"), "23 Dec 2026");
  });

  // 16. Sprint 16: Freemium / Free-Launch Effective Plan Resolver, Period Math & Registration Helpers
  check("resolveEffectivePlan handles FREE_LAUNCH, VIP_COMP, ACTIVE, GRACE, TRIAL, FREE & EXPIRED", () => {
    const now = new Date("2026-12-23T10:00:00.000Z");
    const baseTenant = {
      plan: "FREE" as const,
      subscriptionStatus: "FREE" as const,
      billingCycle: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      graceEndsAt: null,
      trialEndsAt: null,
      isCompFree: false,
      compPlan: null,
      compNote: null,
      compExpiresAt: null,
    };

    // 1) FREE_LAUNCH unlocks everything regardless of stored FREE plan
    const freeLaunch = resolveEffectivePlan(
      baseTenant,
      { monetizationMode: "FREE_LAUNCH" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(freeLaunch.accessSource, "FREE_LAUNCH");
    assert.equal(freeLaunch.featureFlags.multiItemInvoices, true);
    assert.equal(freeLaunch.featureFlags.agreementsAndFleet, true);
    assert.equal(freeLaunch.featureFlags.fullBackups, true);
    assert.ok(freeLaunch.maxWorkspaces >= 10);

    // 2) FREEMIUM + FREE enforces soft caps & paid flags
    const freemiumFree = resolveEffectivePlan(
      baseTenant,
      { monetizationMode: "FREEMIUM" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(freemiumFree.accessSource, "FREE");
    assert.equal(freemiumFree.effectivePlan, "FREE");
    assert.equal(freemiumFree.maxWorkspaces, 2);
    assert.equal(freemiumFree.featureFlags.multiItemInvoices, false);
    assert.equal(freemiumFree.featureFlags.fullBackups, false);
    assert.equal(freemiumFree.featureFlags.csvExport, true);

    // 3) FREEMIUM + VIP_COMP (Lifetime) stays unlocked at PRO/ENTERPRISE
    const vip = resolveEffectivePlan(
      { ...baseTenant, isCompFree: true, compPlan: "ENTERPRISE", compNote: "Family" },
      { monetizationMode: "FREEMIUM" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(vip.accessSource, "VIP_COMP");
    assert.equal(vip.effectivePlan, "ENTERPRISE");
    assert.equal(vip.isCompFree, true);
    assert.equal(vip.featureFlags.multiItemInvoices, true);

    // 4) FREEMIUM + ACTIVE Paid (expiring within 7 days flags isExpiringSoon)
    const activePaid = resolveEffectivePlan(
      {
        ...baseTenant,
        plan: "PRO",
        subscriptionStatus: "ACTIVE",
        currentPeriodEnd: new Date("2026-12-28T10:00:00.000Z"),
      },
      { monetizationMode: "FREEMIUM" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(activePaid.accessSource, "ACTIVE");
    assert.equal(activePaid.effectivePlan, "PRO");
    assert.equal(activePaid.isExpiringSoon, true);
    assert.equal(activePaid.daysRemaining, 5);

    // 5) FREEMIUM + GRACE window keeps PRO unlocked with expiring banner
    const grace = resolveEffectivePlan(
      {
        ...baseTenant,
        plan: "PRO",
        subscriptionStatus: "PAST_DUE",
        currentPeriodEnd: new Date("2026-12-20T10:00:00.000Z"),
        graceEndsAt: new Date("2026-12-27T10:00:00.000Z"),
      },
      { monetizationMode: "FREEMIUM" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(grace.accessSource, "GRACE");
    assert.equal(grace.effectivePlan, "PRO");
    assert.equal(grace.isExpiringSoon, true);

    // 6) FREEMIUM + Active TRIAL grants PRO
    const trial = resolveEffectivePlan(
      {
        ...baseTenant,
        subscriptionStatus: "TRIAL",
        trialEndsAt: new Date("2027-01-02T10:00:00.000Z"),
      },
      { monetizationMode: "FREEMIUM" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(trial.accessSource, "TRIAL");
    assert.equal(trial.effectivePlan, "PRO");

    // 7) FREEMIUM + EXPIRED soft-locks back to FREE
    const expired = resolveEffectivePlan(
      {
        ...baseTenant,
        plan: "PRO",
        subscriptionStatus: "ACTIVE",
        currentPeriodEnd: new Date("2026-12-01T10:00:00.000Z"),
        graceEndsAt: new Date("2026-12-08T10:00:00.000Z"),
      },
      { monetizationMode: "FREEMIUM" },
      DEFAULT_PLAN_CONFIGS,
      now
    );
    assert.equal(expired.accessSource, "EXPIRED");
    assert.equal(expired.effectivePlan, "FREE");
    assert.equal(expired.isExpired, true);
    assert.equal(expired.featureFlags.multiItemInvoices, false);
  });

  check("calculateSubscriptionPeriod extends early renewals & handles monthly/yearly + grace", () => {
    const now = new Date("2026-12-23T00:00:00.000Z");
    const freshMonthly = calculateSubscriptionPeriod({
      currentPeriodEnd: null,
      billingCycle: "MONTHLY",
      graceDays: 7,
      now,
    });
    assert.equal(freshMonthly.periodStart.toISOString().slice(0, 10), "2026-12-23");
    assert.equal(freshMonthly.periodEnd.toISOString().slice(0, 10), "2027-01-22");
    assert.equal(freshMonthly.graceEndsAt.toISOString().slice(0, 10), "2027-01-29");

    const earlyYearly = calculateSubscriptionPeriod({
      currentPeriodEnd: new Date("2027-01-10T00:00:00.000Z"),
      billingCycle: "YEARLY",
      graceDays: 5,
      now,
    });
    assert.equal(earlyYearly.periodStart.toISOString().slice(0, 10), "2027-01-10");
    assert.equal(earlyYearly.periodEnd.toISOString().slice(0, 10), "2028-01-10");
    assert.equal(earlyYearly.graceEndsAt.toISOString().slice(0, 10), "2028-01-15");
  });

  check("defaultSpaceNameForTemplate & detectSpaceNameMismatch flag Business/Home mismatches cleanly", () => {
    assert.equal(defaultSpaceNameForTemplate("FURNITURE_SHOP"), "Main Furniture Shop");
    assert.equal(defaultSpaceNameForTemplate("HOME_HOUSEHOLD"), "Family Home");
    assert.equal(detectSpaceNameMismatch("BUSINESS", "My Home"), "BUSINESS_NAMED_HOME");
    assert.equal(detectSpaceNameMismatch("HOME", "Furniture Shop"), "HOME_NAMED_BUSINESS");
    assert.equal(detectSpaceNameMismatch("BUSINESS", "Mashallah Furniture B1"), null);
    assert.equal(detectSpaceNameMismatch("HOME", "Khan Family Home"), null);
  });

  console.log(`\nAll ${passed} smoke checks passed cleanly!`);
}

runSmokeChecks().catch((err) => {
  console.error("\nSmoke check failed:", err);
  process.exit(1);
});
