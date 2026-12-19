import type {
  AgreementKind,
  AgreementRateType,
  AssetEventType,
  AssetType,
  PartyType,
  ScheduleCadence,
  SettlementCycle,
  TransactionKind,
  UnitCostType,
  UnitMode,
  UnitStatus,
  WalletType,
  WorkLogStatus,
  WorkspaceRole,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";

export type AppLocale = "en" | "ur";

export const EN_DICTIONARY = {
  // Common
  "common.all": "All",
  "common.none": "None",
  "common.cancel": "Cancel",
  "common.close": "Close",
  "common.done": "Done",
  "common.save": "Save",
  "common.saving": "Saving...",
  "common.creating": "Creating...",
  "common.adding": "Adding...",
  "common.updating": "Updating...",
  "common.uploading": "Uploading...",
  "common.edit": "Edit",
  "common.skip": "Skip",
  "common.active": "Active",
  "common.settled": "Settled",
  "common.optional": "Optional",
  "common.notesOptional": "Notes (optional)",
  "common.amountPkr": "Amount (PKR)",
  "common.amountPlaceholder": "Amount",
  "common.businessHomeOs": "Business & Home OS",
  "common.selectWorkspace": "Select a workspace to continue.",

  // Navigation
  "nav.home": "Home",
  "nav.ledger": "Ledger",
  "nav.units": "Units",
  "nav.people": "People",
  "nav.plan": "Plan & Assets",
  "nav.planShort": "Plan",
  "nav.admin": "Super Admin",
  "nav.settings": "Settings",
  "nav.quickAdd": "Quick Add",
  "nav.newWorkspace": "New Workspace",
  "nav.applyTemplate": "Apply Industry Template",
  "nav.yourWorkspaces": "Your Workspaces",
  "nav.signOut": "Sign Out",

  // Quick Actions
  "action.logExpense": "Log Expense",
  "action.recordSale": "Record Sale",
  "action.transferCash": "Transfer Cash",
  "action.giveKharcha": "Give Kharcha",
  "action.settleDue": "Settle Due",
  "action.snapBill": "Snap Bill",

  // Dashboard & KPIs
  "dash.cashOnHand": "Workspace Cash on Hand",
  "dash.whoOwesWhom": "Who Owes Whom",
  "dash.toReceive": "To Receive",
  "dash.toPay": "To Pay",
  "dash.smartNudges": "Smart Nudges",
  "dash.pendingApprovals": "Pending Approvals",
  "dash.recentActivity": "Recent Activity",
  "dash.viewAll": "View All",
  "dash.addWallet": "Wallet",
  "dash.approve": "Approve",
  "dash.reject": "Reject",
  "dash.settle": "Settle",
  "dash.settleNow": "Settle Now",
  "dash.morningDigest": "Morning Digest",
  "dash.sendWhatsApp": "Send to WhatsApp",
  "dash.copyDigest": "Copy Digest",
  "dash.inPrefix": "in",
  "dash.transferShort": "Transfer",
  "dash.custodianBadge": "Custodian",
  "dash.custodianFocus": "Custodian Focus",
  "dash.netLabel": "Net",
  "dash.allPartiesSettled": "All parties and external custodians are settled.",
  "dash.nudgesSubtitle": "Schedules, upkeep, stock & settlements",
  "dash.snooze": "Snooze",
  "dash.openAsset": "Open Asset",
  "dash.restock": "Restock",
  "dash.allUpToDate":
    "Everything is up to date — no overdue schedules, maintenance, or low stock alerts.",
  "dash.approvalsSubtitle": "Field logs awaiting owner sign-off",
  "dash.noPendingApprovals": "No pending approvals right now.",
  "dash.submittedBy": "Submitted by",
  "dash.oneTapApprove": "1-Tap Approve",
  "dash.approving": "Approving...",
  "dash.postedIn": "Posted In:",
  "dash.outPrefix": "Out:",
  "dash.fullLedger": "Full Ledger",
  "dash.noEntriesYet":
    "No ledger entries yet. Tap Quick Add to record your first entry.",
  "dash.splitBadge": "Split",
  "dash.pendingTag": "Pending",
  "dash.voidedTag": "Voided",
  "dash.noWalletsRole": "No wallets visible for your role in this workspace yet.",

  // Ledger & Reports
  "ledger.title": "Double-Entry Ledger",
  "ledger.exportCsv": "Export CSV",
  "ledger.newEntry": "New Entry",
  "ledger.totalIncome": "Total Income",
  "ledger.expensesKharcha": "Expenses & Kharcha",
  "ledger.netCashflow": "Net Cashflow",
  "ledger.soldUnitsProfit": "Sold Units Profit",

  // Khatta, Units & QR
  "khatta.shareWhatsApp": "Share on WhatsApp",
  "khatta.copy": "Copy",
  "khatta.copied": "Copied!",
  "khatta.printPdf": "Print / PDF",
  "khatta.button": "Khatta",
  "units.qrTag": "QR Tag",
  "units.printTag": "Print Tag",
  "units.downloadPng": "Download PNG",
  "units.qrDesc":
    "Print and tape this sticker onto the item. Scanning with any phone camera opens its full cost stack & sale screen.",

  // Settings & Language
  "settings.title": "Account & Workspace Settings",
  "settings.profileTab": "My Profile & Password",
  "settings.auditTab": "Workspace Audit Log",
  "settings.languageLabel": "App Language (EN / اردو)",
  "settings.saveChanges": "Save Changes",

  // Auth (Login & Register)
  "auth.signInTitle": "Sign in to HisaabFlow",
  "auth.signInSub":
    "One login for your shop, godown, family wallets, and personal budget.",
  "auth.emailOrPhone": "Email or Phone Number",
  "auth.emailOrPhonePlaceholder": "owner@hisaabflow.local or +923001110001",
  "auth.password": "Password",
  "auth.passwordPlaceholder": "Enter your password",
  "auth.signIn": "Sign In",
  "auth.signingIn": "Signing in...",
  "auth.noAccountPrompt": "Setting up a new business or household?",
  "auth.createAccountLink": "Create account",
  "auth.demoSwitcherTitle": "Demo Role Switcher",
  "auth.demoSwitcherSub":
    "Dev-only 1-click sign in for seeded accounts (password123)",
  "auth.oneTap": "1-tap",
  "auth.registerTitle": "Create your HisaabFlow account",
  "auth.registerSub":
    "Start with one workspace now—add branches, godowns, or home budgets anytime.",
  "auth.yourName": "Your Name",
  "auth.yourNamePlaceholder": "e.g. Bilal Ahmed",
  "auth.minPasswordPlaceholder": "At least 6 characters",
  "auth.emailOrUsePhone": "Email (or use Phone)",
  "auth.phoneOptional": "Phone (optional if email set)",
  "auth.businessFamilyName": "Business / Family Name",
  "auth.businessFamilyPlaceholder": "e.g. Al-Madina Furniture & Family",
  "auth.firstWorkspaceName": "First Workspace Name",
  "auth.firstWorkspacePlaceholder": "e.g. Main Furniture Shop",
  "auth.chooseTemplate": "Choose Starter Template",
  "auth.createAccountBtn": "Create Account",
  "auth.creatingAccount": "Creating account...",
  "auth.alreadyHaveAccount": "Already have an account?",
  "auth.signInLink": "Sign in",
  "auth.tplFurnitureDesc":
    "Showroom sales, split receipts, polish & carpenter costing",
  "auth.tplHomeDesc":
    "Daily allowances, weekly milk, rashan & smart reminders",
  "auth.tplWorkshopDesc":
    "Godown raw material, worker kharcha & delivery vehicles",
  "auth.tplRetailDesc":
    "Cash till, supplier credit aging & salesman approvals",
  "auth.tplCustomDesc":
    "Clean workspace tailored to your own wallets & categories",

  // Download Page
  "download.badgeApk": "Android App (APK)",
  "download.badgeOfficial": "Direct Official Build",
  "download.title": "Download HisaabFlow for Android",
  "download.subtitle":
    "Run your shop wallets, furniture stock QR tags, worker kharcha approvals, and family expenses natively on Android with offline sync built in.",
  "download.versionPrefix": "Version",
  "download.updatedPrefix": "Updated",
  "download.downloadApkBtn": "Download Android APK",
  "download.whatsNew": "What's New:",
  "download.comingSoonTitle":
    "Android APK Coming Soon — Use Web App / Install PWA",
  "download.comingSoonDesc":
    "The native APK release has not been uploaded by the platform admin yet. You can already install HisaabFlow directly to your phone's Home Screen from Chrome (\"Add to Home Screen\") with full offline support!",
  "download.continueWeb": "Continue on Web",
  "download.createFreeAccount": "Create Free Account",
  "download.guideTitle": "3-Step Android Install Guide",
  "download.step1Title": "Download the APK",
  "download.step1Desc":
    "Tap Download Android APK above and wait for HisaabFlow-v*.apk to finish downloading.",
  "download.step2Title": "Enable Install Unknown Apps",
  "download.step2Desc":
    "Tap the downloaded file. If prompted by Android, allow your browser to install apps from this source.",
  "download.step3Title": "Open & Sign In",
  "download.step3Desc":
    "Launch HisaabFlow from your home screen and sign in with your shop or family phone/email.",
  "download.pwaTip":
    "Prefer zero-install? Open HisaabFlow in Chrome on Android and tap Menu -> Add to Home Screen.",

  // Quick Add & Smart Fill
  "qa.postingTo": "Posting to",
  "qa.smartFillHeader": "Smart Fill (Urdu/English, Voice, or Bill)",
  "qa.smartFillPlaceholder":
    "e.g. Rafiq ko 2000 kharcha diya or Weekly milk 2800",
  "qa.magicFill": "Magic Fill",
  "qa.parsing": "Parsing...",
  "qa.aiFilledBadge": "AI Filled — review & save",
  "qa.smartFilledBadge": "Smart Filled — review & save",
  "qa.helperExpense": "Shop costs, polish, bills, or household spend",
  "qa.helperSale": "Cash sale, booking advance, or split receipt",
  "qa.helperTransfer": "Move money between wallets or settle custodian",
  "qa.helperKharcha": "Daily worker advance or driver allowance",
  "qa.helperSettle": "Clear customer receivable or supplier payable",
  "qa.helperSnapBill": "Capture paper receipt photo & post expense",
  "qa.totalAmount": "Total Amount (PKR)",
  "qa.titleLabel": "Title / Description",
  "qa.receivedFromParty": "Received From Party",
  "qa.paidToParty": "Paid To Party",
  "qa.partyRequired": "Party (required)",
  "qa.partyOptional": "Party (optional / for credit)",
  "qa.category": "Category",
  "qa.selectCategory": "Select category",
  "qa.crossWorkspaceTitle": "Transfer to Another Workspace",
  "qa.crossWorkspaceSub": "Atomic paired entry (e.g. Shop -> Home Expenses)",
  "qa.fromWallet": "From Wallet",
  "qa.toWallet": "To Wallet",
  "qa.destWorkspace": "Destination Workspace",
  "qa.destWallet": "Destination Wallet",
  "qa.noDestWallets": "No wallets found in destination workspace",
  "qa.walletLabel": "Wallet",
  "qa.splitAcrossWallets": "Split Across Wallets",
  "qa.useSingleWallet": "Use Single Wallet",
  "qa.addSplitToggle": "+ Split Across Wallets",
  "qa.addWalletLine": "Add Wallet Line",
  "qa.walletsSum": "Wallets",
  "qa.creditDue": "Credit Due",
  "qa.fullyAllocated": "Fully allocated",
  "qa.noWalletsNotice":
    "No workspace wallets available for your role — this entry will be recorded against your selected party balance for approval.",
  "qa.billPhotoReady": "Bill photo ready",
  "qa.willAttachLedger": "Will attach to this ledger entry",
  "qa.compressingReceipt": "Compressing receipt to WebP...",
  "qa.attachReceipt": "Attach Bill / Receipt Photo (auto WebP <400KB)",
  "qa.notesPlaceholder": "Receipt #, item details, or split note",
  "qa.changeType": "Change Type",
  "qa.saveEntry": "Save",

  // New Workspace / Apply Template / Offline Sync / Add Wallet
  "ws.createTitle": "Create Workspace",
  "ws.createDesc":
    "Add a branch, godown, household budget, or personal ledger under your account.",
  "ws.nameLabel": "Workspace Name",
  "ws.namePlaceholder": "e.g. Branch 2 Showroom or Godown",
  "ws.typeLabel": "Workspace Type",
  "ws.templateLabel": "Industry Template",
  "ws.applyDescPrefix": "Enrich",
  "ws.applyDescSuffix":
    "with starter categories for another industry. Existing categories and transactions are never deleted.",
  "ws.applyBtn": "Apply",
  "ws.syncMissingBtn": "Sync Missing",
  "ws.applying": "Applying...",
  "ws.moreCategories": "more",

  "offline.offline": "Offline",
  "offline.syncing": "Syncing...",
  "offline.synced": "Synced",
  "offline.queued": "Queued",
  "offline.viewQueue": "View Queue",
  "offline.status": "Status",
  "offline.queueTitle": "Offline Sync Queue",
  "offline.onlineDesc":
    "Connection is live. Queued shop & worker entries sync automatically without double-posting.",
  "offline.offlineDesc":
    "You are offline. New entries are saved safely on this device and will sync once internet returns.",
  "offline.allSynced": "All offline entries are synced.",
  "offline.ledgerEntry": "Ledger Entry",
  "offline.workLog": "Work Log",
  "offline.syncNow": "Sync Now",

  "wallet.addTitle": "Add Wallet",
  "wallet.addDesc":
    "Track cash in hand, shop till, bank accounts, or external family custodians.",
  "wallet.nameLabel": "Wallet Name",
  "wallet.namePlaceholder": "e.g. Father Cash or Meezan Bank",
  "wallet.typeLabel": "Account Type",
  "wallet.openingBalance": "Opening Balance (PKR)",
  "wallet.externalCustodian": "External Custodian Account",
  "wallet.externalCustodianDesc":
    "Track net Give/Take between this account and the workspace",

  // Contributor Portal & Work Log Dialog
  "contrib.title": "My Work & Kharcha",
  "contrib.submitWork": "Submit Work / Trip",
  "contrib.approvedWork": "Approved Work",
  "contrib.readySettlement": "Ready for next settlement",
  "contrib.kharchaTaken": "Kharcha Taken",
  "contrib.totalAdvances": "Total advances logged",
  "contrib.netBalance": "Net Balance",
  "contrib.pendingToReceive": "Pending to receive from shop",
  "contrib.owedToShop": "Advance / balance owed to shop",
  "contrib.allSettled": "All settled",
  "contrib.myLogs": "My Submitted Logs",
  "contrib.entries": "entries",
  "contrib.noLogsTitle": "No work logs submitted yet",
  "contrib.noLogsDesc":
    "Tap Submit Work / Trip above to log completed pieces or delivery runs with photo proof.",
  "contrib.reasonPrefix": "Reason:",
  "contrib.at": "at",

  "worklog.submitTitle": "Submit Work or Trip",
  "worklog.logTitle": "Log Work, Trip, or Split",
  "worklog.defaultDesc":
    "Record completed work, fleet trip fares, or profit shares.",
  "worklog.agreementLabel": "Agreement",
  "worklog.descLabel": "Work / Trip Description",
  "worklog.descPlaceholder": "e.g. Polish on 2 wardrobes or Daily Rickshaw Run",
  "worklog.qtyTrips": "Qty / Trips",
  "worklog.grossProfit": "Gross / Profit",
  "worklog.grossPkr": "Gross (PKR)",
  "worklog.fuelDeduct": "Fuel / Deduct",
  "worklog.calculatedPayable": "Calculated Payable",
  "worklog.splitRateHint": "% split",
  "worklog.baseRateHint": "Base rate",
  "worklog.directNetHint": "Direct net amount",
  "worklog.linkUnitLabel": "Link to Furniture Unit (optional)",
  "worklog.notLinkedUnit": "Not linked to a specific unit",
  "worklog.addCostToUnit":
    "Also add this cost to the Unit cost stack on approval",
  "worklog.photoReady": "Photo ready",
  "worklog.compressingPhoto": "Compressing photo to WebP...",
  "worklog.attachPhoto": "Attach Work / Receipt Photo (auto WebP <400KB)",
  "worklog.autoApprove": "Approve & post to ledger immediately",
  "worklog.submitForApproval": "Submit for Approval",
  "worklog.approveAndSave": "Approve & Save",
  "worklog.savePending": "Save Pending Log",

  // Units Hub, New Unit & Unit Detail Sheet
  "units.title": "Units & Inventory",
  "units.trackedSuffix": "items tracked with layered costs",
  "units.newUnitBtn": "New Unit / Booking",
  "units.tabAll": "All",
  "units.tabReady": "Ready",
  "units.tabInProgress": "In Progress",
  "units.tabPassThrough": "Pass-Through",
  "units.tabRawMaterials": "Raw Materials",
  "units.tabSold": "Sold",
  "units.lowStockOnly": "Low Stock Only",
  "units.lowStockBadge": "Low Stock",
  "units.searchPlaceholder":
    "Search by code (FUR-101), title, or description...",
  "units.emptyTitle": "No units match this filter yet",
  "units.emptyDesc":
    "Add furniture stock, a refurbish piece, a pass-through booking, or raw materials to track layered costs.",
  "units.qtyPrefix": "Qty:",
  "units.costLayers": "cost layers",
  "units.costPrefix": "Cost:",
  "units.tapForDetails": "Tap for details",
  "units.netProfit": "Net Profit",
  "units.estMargin": "Est. Margin",
  "units.newDialogTitle": "New Unit or Pass-Through Booking",
  "units.newDialogDesc":
    "Track furniture items, refurbish jobs, pass-through bookings, or raw materials with layered costs.",
  "units.modeLabel": "Mode",
  "units.titleLabel": "Title",
  "units.titlePlaceholder": "e.g. 3-Door Sheesham Wardrobe",
  "units.tagOptional": "Tag (optional)",
  "units.tagAuto": "Auto",
  "units.attachedOnSave": "Attached automatically on save",
  "units.compressingUpload": "Compressing to WebP & uploading...",
  "units.snapCoverPhoto":
    "Tap to Snap or Upload Cover Photo (auto WebP <400KB)",
  "units.qty": "Qty",
  "units.unitMeasure": "Unit",
  "units.lowAlert": "Low Alert",
  "units.expectedSalePrice": "Expected Sale Price (PKR)",
  "units.sourceShopSupplier": "Source Shop / Supplier",
  "units.supplierOptional": "Supplier Party (optional)",
  "units.customerBookingFor": "Customer Booking For",
  "units.selectCustomerOptional": "Select customer (optional)",
  "units.passThroughCostTitle":
    "Pass-Through Source Cost (auto-creates Supplier Payable)",
  "units.initialCostTitle":
    "Initial Purchase Cost (optional — auto-posts to Ledger)",
  "units.costAmountPlaceholder": "Cost amount (PKR)",
  "units.paidCash": "Paid Cash",
  "units.onCredit": "On Credit",
  "units.paidByPrefix": "Paid by:",
  "units.notesDetails": "Notes / Details (optional)",
  "units.notesPlaceholder": "Wood finish, dimensions, or order details",
  "units.createUnitBtn": "Create Unit",
  "units.photos": "Photos",
  "units.addPhoto": "Add Photo",
  "units.noPhotos":
    "No photos yet. Snap furniture or bill photos (auto-compressed WebP).",
  "units.quantity": "Quantity",
  "units.totalCost": "Total Cost",
  "units.soldFor": "Sold For",
  "units.expectedSale": "Expected Sale",
  "units.realizedNetProfit": "Realized Net Profit",
  "units.projectedMargin": "Projected Margin",
  "units.logPartnerSplit": "Log Partner Profit Split",
  "units.addCostLayer": "Add Cost Layer",
  "units.restockConsume": "Restock / Consume",
  "units.statusLabel": "Status:",
  "units.addCostHeader": "Add Cost Layer (auto-posts to Ledger)",
  "units.costLabelPlaceholder": "Label (e.g. Walnut polish or Mirror glass)",
  "units.paidByWallet": "Paid by Wallet",
  "units.creditPartyPayable": "Credit / Party Payable",
  "units.selectSupplierWorker": "Select supplier / worker party",
  "units.saveCost": "Save Cost",
  "units.recordUnitSale": "Record Unit Sale",
  "units.singleWallet": "Single Wallet",
  "units.splitWallets": "+ Split Wallets",
  "units.salePricePkr": "Sale Price (PKR)",
  "units.qtySold": "Qty Sold",
  "units.walkInCustomer": "Walk-in Customer (or select for credit)",
  "units.receiveInto": "Receive into:",
  "units.addWalletShort": "+ Add wallet",
  "units.posting": "Posting...",
  "units.completeSale": "Complete Sale",
  "units.restockBtn": "+ Restock",
  "units.consumeBtn": "- Consume",
  "units.totalCostPkr": "Total cost (PKR)",
  "units.allocatedCostOptional": "Allocated cost (optional)",
  "units.payFrom": "Pay from:",
  "units.generalWorkshopUse": "General workshop use (or attach to a unit)",
  "units.addStock": "Add Stock",
  "units.consumeStock": "Consume Stock",
  "units.layeredCostStack": "Layered Cost Stack",
  "units.costsHiddenRole":
    "Cost breakdown and profit margins are hidden for your role.",
  "units.noCostLayers":
    "No cost layers added yet. Tap Add Cost Layer to log purchase, repair, polish, mirror, or fittings.",
  "units.paidVia": "Paid via",
  "units.creditPayablePrefix": "Credit Payable:",
  "units.internalAllocation": "Internal stock allocation",

  // People Hub, Parties, Team, Agreements & Settlement
  "people.tabParties": "Parties & Balances",
  "people.tabAgreements": "Agreements & Settlements",
  "people.tabTeam": "Team & Logins",

  "party.addBtn": "Add Party",
  "party.addDesc":
    "Track balances for customers, suppliers, workers, drivers, or landlords in",
  "party.nameLabel": "Party Name",
  "party.namePlaceholder": "e.g. Master Foam Agency or Haji Tariq",
  "party.typeLabel": "Party Type",
  "party.phoneOptional": "Phone (optional)",
  "party.openingBalance": "Opening Balance (PKR)",
  "party.openingHint":
    "Positive (+) = they owe shop. Negative (-) = shop owes them.",
  "party.notesPlaceholder": "Credit terms, section, or vehicle number",
  "party.saveBtn": "Save Party",
  "party.listHeader": "Parties & Live Balances",
  "party.totalSuffix": "total",
  "party.emptyTitle": "No parties in this view yet",
  "party.emptyDesc":
    "Add customers, credit suppliers, polish teams, or drivers to track pending Give/Take balances.",

  "team.title": "Team & Roles",
  "team.signedInAs": "signed in as",
  "team.addMemberBtn": "Add Member",
  "team.addDrawerTitle": "Add Member or Create Login",
  "team.addDrawerDesc":
    "Invite an existing user or create a new staff/family login for",
  "team.fullName": "Full Name",
  "team.fullNamePlaceholder": "e.g. Ustad Rafiq or Bilal",
  "team.phoneNumber": "Phone Number",
  "team.emailOptional": "Email (optional)",
  "team.starterPassword": "Starter Password (required for new logins)",
  "team.workspaceRole": "Workspace Role",
  "team.allowProfitTitle": "Allow Profit Visibility",
  "team.allowProfitDesc":
    "Show net margins and profit-split totals in this workspace",
  "team.scopeNote": "Scope Note (optional)",
  "team.scopePlaceholder": "e.g. Polish team or JazzCash wallet custodian",
  "team.saveMember": "Save Member",
  "team.roleScopedAccess": "Role-Scoped Access",
  "team.custodianScopeDesc":
    "As a Custodian, you see and manage only your assigned wallet transfers and net balance. Full team management is reserved for owners and managers.",
  "team.contributorScopeDesc":
    "As a Contributor, you can log completed work or trips and track your own kharcha balance. Team management is reserved for owners and managers.",
  "team.assignedScope": "Assigned scope:",
  "team.workspaceMembers": "Workspace Members",
  "team.activeSuffix": "active",
  "team.platformOwner": "Platform Owner",
  "team.deactivated": "Deactivated",
  "team.profitVisible": "Profit Visible",
  "team.profitHidden": "Profit Hidden",
  "team.scopePrefix": "Scope:",
  "team.hideProfit": "Hide Profit",
  "team.allowProfit": "Allow Profit",
  "team.resetPassword": "Reset Password",
  "team.deactivate": "Deactivate",
  "team.reactivate": "Reactivate",
  "team.resetModalTitle": "Reset Member Password",
  "team.resetModalDescPrefix": "Set a new temporary password for",
  "team.resetModalDescSuffix":
    "All their active sessions will be signed out immediately.",
  "team.newTempPassword": "New Temporary Password",
  "team.resetting": "Resetting...",
  "team.setPassword": "Set Password",

  "agr.filterAll": "All",
  "agr.filterWorkers": "Workers",
  "agr.filterDrivers": "Fleet Drivers",
  "agr.filterPartners": "Partners",
  "agr.newBtn": "New Agreement",
  "agr.newDesc":
    "Set up worker wages, kharcha rules, fleet driver splits, or partner profit-sharing terms.",
  "agr.partyLabel": "Party (Worker, Driver, or Partner)",
  "agr.selectParty": "Select party",
  "agr.titleLabel": "Agreement Title",
  "agr.titlePlaceholder": "e.g. Weekly Polish Team",
  "agr.scopeLabel": "Scope / Vehicle / Section",
  "agr.scopePlaceholder": "e.g. Loader Rickshaw #1",
  "agr.modeLabel": "Agreement Mode",
  "agr.cycleLabel": "Settlement Cycle",
  "agr.rateLabel": "Rate Model",
  "agr.fixedBase": "Fixed / Base PKR",
  "agr.profitSplitPct": "Profit Split %",
  "agr.enableKharchaTitle": "Enable Kharcha Advance Account",
  "agr.enableKharchaDesc":
    "Deduct daily kharcha automatically during weekly/monthly settlements",
  "agr.termsPlaceholder": "Terms / notes (optional)",
  "agr.createBtn": "Create Agreement",
  "agr.emptyTitle": "No agreements in this filter yet",
  "agr.emptyDesc":
    "Set up worker wage modes, fleet driver profit splits, or branch partnerships for 1-tap settlements.",
  "agr.shopOwes": "Shop owes",
  "agr.owesShop": "Owes shop",
  "agr.kharchaBadge": "Kharcha",
  "agr.approvedLogsBadge": "approved logs",
  "agr.pendingBadge": "pending",
  "agr.liveNetBalance": "Live Net Balance",
  "agr.logWorkTrip": "Log Work / Trip",

  "settle.title": "Settlement Calculator",
  "settle.calculating":
    "Calculating approved work, kharcha advances, and live balance...",
  "settle.recorded": "Settlement Recorded!",
  "settle.workShare": "Work / Share",
  "settle.kharcha": "Kharcha",
  "settle.netSettled": "Net Settled",
  "settle.shareSlipWhatsApp": "Share Slip on WhatsApp",
  "settle.approvedLogs": "Approved Logs",
  "settle.netToPay": "Net To Pay",
  "settle.netToCollect": "Net To Collect",
  "settle.includedApproved": "Included Approved Logs",
  "settle.noNewApproved":
    "No new approved work logs — settling directly against live party balance",
  "settle.shopPaysParty": "Shop Pays Party",
  "settle.partyPaysShop": "Party Pays Shop",
  "settle.netCashLabel": "Net Cash Payout / Collection (PKR)",
  "settle.payFromWallets": "Pay From Wallet(s)",
  "settle.receiveIntoWallets": "Receive Into Wallet(s)",
  "settle.notePlaceholder":
    "Settlement note (e.g. Friday weekly polish clearance)",
  "settle.settling": "Settling...",
  "settle.markSettled": "Mark Settled",

  // Plan Hub & Asset Detail Sheet
  "plan.title": "Plan, Schedules & Assets",
  "plan.subtitle": "flexible household/shop schedules, pagri leases, and upkeep",
  "plan.newScheduleBtn": "New Schedule",
  "plan.newAssetBtn": "New Asset / Lease",
  "plan.tabSchedules": "Recurring & Home Estimates",
  "plan.tabAssets": "Assets, Pagri & Leases",
  "plan.dueOverdue": "Due & Overdue",
  "plan.upcoming": "Upcoming Schedules",
  "plan.overduePrefix": "Overdue",
  "plan.daysShort": "d",
  "plan.dueNow": "Due Now",
  "plan.snoozed": "Snoozed",
  "plan.defaultWallet": "Default workspace wallet",
  "plan.nextPrefix": "Next:",
  "plan.saveAndPost": "Save & Post",
  "plan.confirmPrefix": "Confirm",
  "plan.snooze1d": "Snooze 1d",
  "plan.emptySchedulesTitle": "No recurring schedules yet",
  "plan.emptySchedulesDesc":
    "Add daily allowance, weekly milk, monthly rashan, shop rent, or yearly gandum estimates for 1-tap lazy logging.",
  "plan.emptyAssetsTitle": "No assets or leases tracked yet",
  "plan.emptyAssetsDesc":
    "Track shop pagri deposits, rent, thekedar renewals, flex/bamboo maintenance cycles, or delivery rickshaws.",
  "plan.upkeepDue": "Upkeep Due",
  "plan.assignedTo": "Assigned to:",
  "plan.depositFallback": "Deposit",
  "plan.rentPrefix": "Rent:",
  "plan.perMonth": "/mo",
  "plan.eventsSuffix": "events",
  "plan.openTimeline": "Open Timeline",
  "plan.newScheduleTitle": "New Recurring Schedule",
  "plan.newScheduleDesc": "Get lazy-friendly 1-tap confirmation nudges when due.",
  "plan.scheduleTitlePlaceholder":
    "Title (e.g. Weekly Milk or Wife Daily Allowance)",
  "plan.kindExpense": "Expense",
  "plan.kindTransfer": "Wallet Transfer",
  "plan.kindIncome": "Income",
  "plan.estimatedPkr": "Estimated PKR",
  "plan.everyNDays": "Every N days",
  "plan.categoryOptional": "Category (optional)",
  "plan.fromPrefix": "From:",
  "plan.toPrefix": "To:",
  "plan.saveSchedule": "Save Schedule",
  "plan.newAssetTitle": "New Asset, Pagri or Lease",
  "plan.newAssetDesc":
    "Track pagri deposits, rent, renewal fees, and structural upkeep.",
  "plan.assetNamePlaceholder":
    "Name (e.g. Main Shop Lease or Loader Rickshaw #2)",
  "plan.upkeepCyclePlaceholder": "Upkeep cycle (months)",
  "plan.depositLabelPlaceholder": "Deposit label (e.g. Pagri)",
  "plan.depositValuePlaceholder": "Deposit / Value PKR",
  "plan.monthlyRentPlaceholder": "Monthly Rent PKR (optional)",
  "plan.createRentSchedule": "Also create Monthly Rent recurring schedule",
  "plan.saveAsset": "Save Asset",

  "asset.everyMonthsPrefix": "Every",
  "asset.monthsSuffix": "mos",
  "asset.monthlyRent": "Monthly Rent",
  "asset.loggedEventsTotal": "Logged Events Total",
  "asset.nextMaintDue": "Next Maintenance Due",
  "asset.logEventBtn": "Log Event / Renewal / Maintenance",
  "asset.eventTitlePlaceholder":
    "Title (e.g. Flex & bamboo replacement or Thekedar transfer)",
  "asset.noWalletDeduction": "No wallet deduction",
  "asset.payVia": "Pay via",
  "asset.partyOptional": "Party (optional)",
  "asset.receiptReady": "Receipt photo ready",
  "asset.compressingPhoto": "Compressing photo...",
  "asset.attachPhoto": "Attach Receipt / Agreement Photo",
  "asset.saveEvent": "Save Event",
  "asset.timelineTitle": "Event Timeline",
  "asset.noEvents": "No events recorded yet.",
  "asset.via": "via",
} as const;

export type I18nKey = keyof typeof EN_DICTIONARY;

export const UR_DICTIONARY: Record<I18nKey, string> = {
  // Common
  "common.all": "سب",
  "common.none": "کوئی نہیں",
  "common.cancel": "منسوخ",
  "common.close": "بند کریں",
  "common.done": "مکمل",
  "common.save": "محفوظ کریں",
  "common.saving": "محفوظ ہو رہا ہے...",
  "common.creating": "بن رہا ہے...",
  "common.adding": "شامل ہو رہا ہے...",
  "common.updating": "اپڈیٹ ہو رہا ہے...",
  "common.uploading": "اپ لوڈ ہو رہا ہے...",
  "common.edit": "ترمیم",
  "common.skip": "چھوڑیں",
  "common.active": "فعال",
  "common.settled": "حساب برابر",
  "common.optional": "اختیاری",
  "common.notesOptional": "نوٹس (اختیاری)",
  "common.amountPkr": "رقم (روپے)",
  "common.amountPlaceholder": "رقم",
  "common.businessHomeOs": "دکان اور گھر کا کھاتہ سسٹم",
  "common.selectWorkspace": "جاری رکھنے کے لیے ورک اسپیس منتخب کریں۔",

  // Navigation
  "nav.home": "ہوم",
  "nav.ledger": "کھاتہ / لیجر",
  "nav.units": "اسٹاک / سامان",
  "nav.people": "افراد و پارٹیز",
  "nav.plan": "شیڈول و اثاثے",
  "nav.planShort": "شیڈول",
  "nav.admin": "سپر ایڈمن",
  "nav.settings": "سیٹنگز",
  "nav.quickAdd": "فوری اندراج",
  "nav.newWorkspace": "نیا ورک اسپیس",
  "nav.applyTemplate": "ٹیمپلیٹ تبدیل کریں",
  "nav.yourWorkspaces": "آپ کے ورک اسپیس",
  "nav.signOut": "لاگ آؤٹ",

  // Quick Actions
  "action.logExpense": "خرچہ درج کریں",
  "action.recordSale": "فروخت درج کریں",
  "action.transferCash": "رقم منتقل کریں",
  "action.giveKharcha": "خرچہ دیں",
  "action.settleDue": "حساب برابر کریں",
  "action.snapBill": "بل کی تصویر",

  // Dashboard & KPIs
  "dash.cashOnHand": "دستیاب کیش بیلنس",
  "dash.whoOwesWhom": "لین دین کا حساب",
  "dash.toReceive": "وصولی بقایا",
  "dash.toPay": "ادائیگی بقایا",
  "dash.smartNudges": "یاد دہانیاں",
  "dash.pendingApprovals": "منظوری کے منتظر",
  "dash.recentActivity": "حالیہ اندراجات",
  "dash.viewAll": "سب دیکھیں",
  "dash.addWallet": "والٹ",
  "dash.approve": "منظور کریں",
  "dash.reject": "مسترد کریں",
  "dash.settle": "حساب کریں",
  "dash.settleNow": "حساب برابر کریں",
  "dash.morningDigest": "صبح کی رپورٹ",
  "dash.sendWhatsApp": "واٹس ایپ پر بھیجیں",
  "dash.copyDigest": "رپورٹ کاپی کریں",
  "dash.inPrefix": "برائے",
  "dash.transferShort": "منتقلی",
  "dash.custodianBadge": "کسٹوڈین",
  "dash.custodianFocus": "کسٹوڈین اکاؤنٹ خلاصہ",
  "dash.netLabel": "خالص",
  "dash.allPartiesSettled": "تمام پارٹیز اور کسٹوڈین کا حساب برابر ہے۔",
  "dash.nudgesSubtitle": "شیڈول، مرمت، اسٹاک اور حساب",
  "dash.snooze": "مؤخر",
  "dash.openAsset": "اثاثہ کھولیں",
  "dash.restock": "اسٹاک شامل کریں",
  "dash.allUpToDate":
    "سب کچھ مکمل ہے — کوئی بقایا شیڈول، مرمت یا کم اسٹاک الرٹ نہیں۔",
  "dash.approvalsSubtitle": "کاریگروں کے کام مالک کی منظوری کے منتظر",
  "dash.noPendingApprovals": "اس وقت کوئی منظوری زیرِ التوا نہیں۔",
  "dash.submittedBy": "درج کردہ:",
  "dash.oneTapApprove": "1-ٹیپ منظور کریں",
  "dash.approving": "منظور ہو رہا ہے...",
  "dash.postedIn": "کل آمدنی:",
  "dash.outPrefix": "کل خرچ:",
  "dash.fullLedger": "مکمل کھاتہ",
  "dash.noEntriesYet":
    "ابھی کوئی اندراج نہیں۔ پہلا اندراج کرنے کے لیے فوری اندراج پر ٹیپ کریں۔",
  "dash.splitBadge": "تقسیم",
  "dash.pendingTag": "زیرِ غور",
  "dash.voidedTag": "منسوخ",
  "dash.noWalletsRole": "اس ورک اسپیس میں آپ کے رول کے لیے کوئی والٹ نہیں۔",

  // Ledger & Reports
  "ledger.title": "کھاتہ اور ڈبل انٹری لیجر",
  "ledger.exportCsv": "CSV ڈاؤن لوڈ",
  "ledger.newEntry": "نیا اندراج",
  "ledger.totalIncome": "کل آمدنی",
  "ledger.expensesKharcha": "اخراجات و خرچہ",
  "ledger.netCashflow": "خالص کیش فلو",
  "ledger.soldUnitsProfit": "فروخت شدہ سامان منافع",

  // Khatta, Units & QR
  "khatta.shareWhatsApp": "واٹس ایپ شیئر",
  "khatta.copy": "کاپی کریں",
  "khatta.copied": "کاپی ہو گیا!",
  "khatta.printPdf": "پرنٹ / پی ڈی ایف",
  "khatta.button": "کھاتہ",
  "units.qrTag": "QR اسٹیکر",
  "units.printTag": "اسٹیکر پرنٹ کریں",
  "units.downloadPng": "PNG ڈاؤن لوڈ",
  "units.qrDesc":
    "یہ اسٹیکر پرنٹ کر کے سامان پر چسپاں کریں۔ موبائل کیمرے سے اسکین کرتے ہی مکمل لاگت اور فروخت اسکرین کھل جائے گی۔",

  // Settings & Language
  "settings.title": "اکاؤنٹ اور ورک اسپیس سیٹنگز",
  "settings.profileTab": "میری پروفائل اور پاس ورڈ",
  "settings.auditTab": "ورک اسپیس آڈٹ لاگ",
  "settings.languageLabel": "ایپ کی زبان (EN / اردو)",
  "settings.saveChanges": "تبدیلیاں محفوظ کریں",

  // Auth (Login & Register)
  "auth.signInTitle": "حساب فلو میں لاگ ان کریں",
  "auth.signInSub":
    "آپ کی دکان، گودام، گھریلو والٹس اور ذاتی بجٹ کے لیے ایک ہی لاگ ان۔",
  "auth.emailOrPhone": "ای میل یا فون نمبر",
  "auth.emailOrPhonePlaceholder": "owner@hisaabflow.local یا +923001110001",
  "auth.password": "پاس ورڈ",
  "auth.passwordPlaceholder": "اپنا پاس ورڈ درج کریں",
  "auth.signIn": "لاگ ان کریں",
  "auth.signingIn": "لاگ ان ہو رہا ہے...",
  "auth.noAccountPrompt": "نیا کاروبار یا گھر کا کھاتہ بنانا ہے؟",
  "auth.createAccountLink": "نیا اکاؤنٹ بنائیں",
  "auth.demoSwitcherTitle": "ڈیمو اکاؤنٹ سوئچر",
  "auth.demoSwitcherSub":
    "صرف ڈویلپمنٹ کے لیے 1-کلک ٹیسٹ اکاؤنٹس (password123)",
  "auth.oneTap": "1-کلک",
  "auth.registerTitle": "اپنا حساب فلو اکاؤنٹ بنائیں",
  "auth.registerSub":
    "ابھی ایک ورک اسپیس سے شروع کریں — بعد میں برانچ، گودام یا گھر کا بجٹ شامل کریں۔",
  "auth.yourName": "آپ کا نام",
  "auth.yourNamePlaceholder": "مثلاً بلال احمد",
  "auth.minPasswordPlaceholder": "کم از کم 6 حروف",
  "auth.emailOrUsePhone": "ای میل (یا فون استعمال کریں)",
  "auth.phoneOptional": "فون نمبر (ای میل ہو تو اختیاری)",
  "auth.businessFamilyName": "کاروبار / فیملی کا نام",
  "auth.businessFamilyPlaceholder": "مثلاً المدینہ فرنیچر اینڈ فیملی",
  "auth.firstWorkspaceName": "پہلے ورک اسپیس کا نام",
  "auth.firstWorkspacePlaceholder": "مثلاً مین فرنیچر شاپ",
  "auth.chooseTemplate": "ابتدائی ٹیمپلیٹ منتخب کریں",
  "auth.createAccountBtn": "اکاؤنٹ بنائیں",
  "auth.creatingAccount": "اکاؤنٹ بن رہا ہے...",
  "auth.alreadyHaveAccount": "پہلے سے اکاؤنٹ موجود ہے؟",
  "auth.signInLink": "لاگ ان کریں",
  "auth.tplFurnitureDesc":
    "شوروم فروخت، مشترکہ وصولی، پالش اور کارپینٹر لاگت",
  "auth.tplHomeDesc": "روزانہ خرچہ، ہفتہ وار دودھ، راشن اور یاد دہانیاں",
  "auth.tplWorkshopDesc": "گودام کا خام مال، کاریگر خرچہ اور لوڈر رکشہ",
  "auth.tplRetailDesc": "دکان کا گلہ، سپلائر ادھار اور سیلزمین منظوری",
  "auth.tplCustomDesc": "اپنے والٹس اور کیٹیگریز کے مطابق صاف ورک اسپیس",

  // Download Page
  "download.badgeApk": "اینڈرائیڈ ایپ (APK)",
  "download.badgeOfficial": "آفیشل ڈائریکٹ بلڈ",
  "download.title": "اینڈرائیڈ کے لیے حساب فلو ڈاؤن لوڈ کریں",
  "download.subtitle":
    "دکان کے والٹس، فرنیچر QR اسٹیکرز، کاریگروں کے خرچے اور گھر کے اخراجات آف لائن سپورٹ کے ساتھ اینڈرائیڈ پر چلائیں۔",
  "download.versionPrefix": "ورژن",
  "download.updatedPrefix": "اپڈیٹ",
  "download.downloadApkBtn": "اینڈرائیڈ APK ڈاؤن لوڈ کریں",
  "download.whatsNew": "نئی تبدیلیاں:",
  "download.comingSoonTitle":
    "اینڈرائیڈ APK جلد آ رہا ہے — ویب ایپ / PWA استعمال کریں",
  "download.comingSoonDesc":
    "ایڈمن نے ابھی آفیشل APK اپ لوڈ نہیں کی۔ آپ ابھی کروم براؤزر سے \"Add to Home Screen\" کر کے مکمل آف لائن سپورٹ کے ساتھ ایپ انسٹال کر سکتے ہیں!",
  "download.continueWeb": "ویب پر جاری رکھیں",
  "download.createFreeAccount": "مفت اکاؤنٹ بنائیں",
  "download.guideTitle": "اینڈرائیڈ انسٹالیشن کے 3 آسان مراحل",
  "download.step1Title": "APK فائل ڈاؤن لوڈ کریں",
  "download.step1Desc":
    "اوپر \"اینڈرائیڈ APK ڈاؤن لوڈ کریں\" پر ٹیپ کریں اور فائل مکمل ڈاؤن لوڈ ہونے دیں۔",
  "download.step2Title": "Install Unknown Apps آن کریں",
  "download.step2Desc":
    "ڈاؤن لوڈ فائل کھولیں۔ اگر اینڈرائیڈ اجازت مانگے تو براؤزر کو ایپ انسٹال کرنے کی اجازت دیں۔",
  "download.step3Title": "ایپ کھولیں اور لاگ ان کریں",
  "download.step3Desc":
    "ہوم اسکرین سے حساب فلو کھولیں اور اپنے دکان یا فیملی فون/ای میل سے لاگ ان کریں۔",
  "download.pwaTip":
    "بغیر APK انسٹال کیے استعمال کرنا ہے؟ اینڈرائیڈ کروم میں مینو -> Add to Home Screen پر ٹیپ کریں۔",

  // Quick Add & Smart Fill
  "qa.postingTo": "اندراج برائے",
  "qa.smartFillHeader": "اسمارٹ فل (اردو/انگلش، آواز یا بل کی تصویر)",
  "qa.smartFillPlaceholder": "مثلاً رفیق کو 2000 خرچہ دیا یا ہفتہ وار دودھ 2800",
  "qa.magicFill": "فوری بھریں",
  "qa.parsing": "سمجھا جا رہا ہے...",
  "qa.aiFilledBadge": "AI سے بھر دیا — چیک کر کے محفوظ کریں",
  "qa.smartFilledBadge": "اسمارٹ فل مکمل — چیک کر کے محفوظ کریں",
  "qa.helperExpense": "دکان کا خرچ، پالش، بل یا گھریلو اخراجات",
  "qa.helperSale": "نقد فروخت، بکنگ ایڈوانس یا مشترکہ وصولی",
  "qa.helperTransfer": "والٹس کے درمیان رقم منتقلی یا کسٹوڈین ادائیگی",
  "qa.helperKharcha": "کاریگر کا روزانہ خرچہ یا ڈرائیور الاؤنس",
  "qa.helperSettle": "گاہک سے وصولی یا سپلائر کی بقایا ادائیگی",
  "qa.helperSnapBill": "کاغذی بل کی تصویر لیں اور خرچہ درج کریں",
  "qa.totalAmount": "کل رقم (روپے)",
  "qa.titleLabel": "تفصیل / عنوان",
  "qa.receivedFromParty": "پارٹی سے رقم وصول کی",
  "qa.paidToParty": "پارٹی کو رقم ادا کی",
  "qa.partyRequired": "پارٹی (لازمی)",
  "qa.partyOptional": "پارٹی (اختیاری / ادھار کے لیے)",
  "qa.category": "کیٹیگری",
  "qa.selectCategory": "کیٹیگری منتخب کریں",
  "qa.crossWorkspaceTitle": "دوسرے ورک اسپیس میں رقم بھیجیں",
  "qa.crossWorkspaceSub": "دونوں کھاتوں میں خودکار اندراج (مثلاً دکان ← گھر)",
  "qa.fromWallet": "کس والٹ سے",
  "qa.toWallet": "کس والٹ میں",
  "qa.destWorkspace": "منزل ورک اسپیس",
  "qa.destWallet": "منزل والٹ",
  "qa.noDestWallets": "اس ورک اسپیس میں کوئی والٹ نہیں ملا",
  "qa.walletLabel": "والٹ",
  "qa.splitAcrossWallets": "والٹس میں تقسیم کریں",
  "qa.useSingleWallet": "صرف ایک والٹ",
  "qa.addSplitToggle": "+ والٹس میں تقسیم کریں",
  "qa.addWalletLine": "مزید والٹ شامل کریں",
  "qa.walletsSum": "والٹس",
  "qa.creditDue": "باقی ادھار",
  "qa.fullyAllocated": "مکمل تقسیم ہو گئی",
  "qa.noWalletsNotice":
    "آپ کے رول کے لیے کوئی والٹ دستیاب نہیں — یہ اندراج منظوری کے لیے منتخب پارٹی کے کھاتے میں جائے گا۔",
  "qa.billPhotoReady": "بل کی تصویر تیار ہے",
  "qa.willAttachLedger": "یہ تصویر اندراج کے ساتھ منسلک ہوگی",
  "qa.compressingReceipt": "تصویر کمپریس ہو رہی ہے...",
  "qa.attachReceipt": "بل / رسید کی تصویر لگائیں (آٹو WebP)",
  "qa.notesPlaceholder": "رسید نمبر، سامان کی تفصیل یا نوٹ",
  "qa.changeType": "قسم تبدیل کریں",
  "qa.saveEntry": "محفوظ کریں",

  // New Workspace / Apply Template / Offline Sync / Add Wallet
  "ws.createTitle": "نیا ورک اسپیس بنائیں",
  "ws.createDesc":
    "اپنے اکاؤنٹ میں نئی برانچ، گودام، گھریلو بجٹ یا ذاتی کھاتہ شامل کریں۔",
  "ws.nameLabel": "ورک اسپیس کا نام",
  "ws.namePlaceholder": "مثلاً برانچ 2 شوروم یا گودام",
  "ws.typeLabel": "ورک اسپیس کی قسم",
  "ws.templateLabel": "انڈسٹری ٹیمپلیٹ",
  "ws.applyDescPrefix": "ورک اسپیس",
  "ws.applyDescSuffix":
    "میں نئی کیٹیگریز شامل کریں۔ موجودہ کیٹیگریز اور کھاتہ محفوظ رہیں گے۔",
  "ws.applyBtn": "لاگو کریں",
  "ws.syncMissingBtn": "باقی شامل کریں",
  "ws.applying": "لاگو ہو رہا ہے...",
  "ws.moreCategories": "مزید",

  "offline.offline": "آف لائن",
  "offline.syncing": "سنک ہو رہا ہے...",
  "offline.synced": "سنک ہو گیا",
  "offline.queued": "قطار میں",
  "offline.viewQueue": "قطار دیکھیں",
  "offline.status": "اسٹیٹس",
  "offline.queueTitle": "آف لائن سنک قطار",
  "offline.onlineDesc":
    "انٹرنیٹ بحال ہے۔ قطار میں موجود اندراجات بغیر ڈبل انٹری خودکار سنک ہو جائیں گے۔",
  "offline.offlineDesc":
    "آپ آف لائن ہیں۔ نئے اندراجات موبائل میں محفوظ ہیں اور انٹرنیٹ آتے ہی سنک ہو جائیں گے۔",
  "offline.allSynced": "تمام آف لائن اندراجات سنک ہو چکے ہیں۔",
  "offline.ledgerEntry": "کھاتہ اندراج",
  "offline.workLog": "کام کا ریکارڈ",
  "offline.syncNow": "ابھی سنک کریں",

  "wallet.addTitle": "نیا والٹ شامل کریں",
  "wallet.addDesc":
    "ہاتھ میں نقد رقم، دکان کا گلہ، بینک اکاؤنٹ یا فیملی کسٹوڈین ٹریک کریں۔",
  "wallet.nameLabel": "والٹ کا نام",
  "wallet.namePlaceholder": "مثلاً والد صاحب کیش یا میزان بینک",
  "wallet.typeLabel": "اکاؤنٹ کی قسم",
  "wallet.openingBalance": "ابتدائی بیلنس (روپے)",
  "wallet.externalCustodian": "بیرونی کسٹوڈین اکاؤنٹ",
  "wallet.externalCustodianDesc":
    "اس اکاؤنٹ اور ورک اسپیس کے درمیان لین دین کا خالص حساب رکھیں",

  // Contributor Portal & Work Log Dialog
  "contrib.title": "میرا کام اور خرچہ",
  "contrib.submitWork": "کام / ٹرپ درج کریں",
  "contrib.approvedWork": "منظور شدہ کام",
  "contrib.readySettlement": "اگلے حساب کے لیے تیار",
  "contrib.kharchaTaken": "لیا گیا خرچہ",
  "contrib.totalAdvances": "کل ایڈوانس خرچہ",
  "contrib.netBalance": "بقایا حساب",
  "contrib.pendingToReceive": "دکان سے لینا باقی ہے",
  "contrib.owedToShop": "ایڈوانس / دکان کو دینا باقی ہے",
  "contrib.allSettled": "حساب مکمل برابر ہے",
  "contrib.myLogs": "میرے درج کردہ کام",
  "contrib.entries": "اندراجات",
  "contrib.noLogsTitle": "ابھی کوئی کام درج نہیں ہوا",
  "contrib.noLogsDesc":
    "مکمل کام یا ڈلیوری ٹرپ کی تفصیل اور تصویر بھیجنے کے لیے اوپر \"کام / ٹرپ درج کریں\" پر ٹیپ کریں۔",
  "contrib.reasonPrefix": "وجہ:",
  "contrib.at": "برائے",

  "worklog.submitTitle": "کام یا ٹرپ درج کریں",
  "worklog.logTitle": "کام، ٹرپ یا منافع حصہ درج کریں",
  "worklog.defaultDesc":
    "مکمل شدہ کام، لوڈر ٹرپ کرایہ یا منافع کا حصہ ریکارڈ کریں۔",
  "worklog.agreementLabel": "معاہدہ",
  "worklog.descLabel": "کام / ٹرپ کی تفصیل",
  "worklog.descPlaceholder": "مثلاً 2 الماریوں کی پالش یا روزانہ رکشہ چکر",
  "worklog.qtyTrips": "تعداد / چکر",
  "worklog.grossProfit": "کل رقم / منافع",
  "worklog.grossPkr": "کل رقم (روپے)",
  "worklog.fuelDeduct": "پیٹرول / کٹوتی",
  "worklog.calculatedPayable": "حتمی قابلِ ادائیگی رقم",
  "worklog.splitRateHint": "% حصہ",
  "worklog.baseRateHint": "بنیادی ریٹ",
  "worklog.directNetHint": "براہِ راست خالص رقم",
  "worklog.linkUnitLabel": "فرنیچر یونٹ سے جوڑیں (اختیاری)",
  "worklog.notLinkedUnit": "کسی خاص یونٹ سے منسلک نہیں",
  "worklog.addCostToUnit":
    "منظوری پر یہ رقم یونٹ کی لاگت میں بھی شامل کریں",
  "worklog.photoReady": "تصویر تیار ہے",
  "worklog.compressingPhoto": "تصویر کمپریس ہو رہی ہے...",
  "worklog.attachPhoto": "کام یا رسید کی تصویر لگائیں (آٹو WebP)",
  "worklog.autoApprove": "فوری منظور کر کے کھاتے میں درج کریں",
  "worklog.submitForApproval": "منظوری کے لیے بھیجیں",
  "worklog.approveAndSave": "منظور و محفوظ کریں",
  "worklog.savePending": "پینڈنگ میں محفوظ کریں",

  // Units Hub, New Unit & Unit Detail Sheet
  "units.title": "اسٹاک اور سامان",
  "units.trackedSuffix": "آئٹمز بمعہ لاگت ریکارڈ",
  "units.newUnitBtn": "نیا یونٹ / بکنگ",
  "units.tabAll": "سب",
  "units.tabReady": "تیار",
  "units.tabInProgress": "تیاری میں",
  "units.tabPassThrough": "پاس تھرو بکنگ",
  "units.tabRawMaterials": "خام مال",
  "units.tabSold": "فروخت شدہ",
  "units.lowStockOnly": "صرف کم اسٹاک",
  "units.lowStockBadge": "اسٹاک کم ہے",
  "units.searchPlaceholder": "کوڈ (FUR-101)، نام یا تفصیل تلاش کریں...",
  "units.emptyTitle": "اس فلٹر میں کوئی سامان موجود نہیں",
  "units.emptyDesc":
    "مکمل لاگت اور منافع جاننے کے لیے فرنیچر اسٹاک، مرمت کا سامان، پاس تھرو بکنگ یا خام مال شامل کریں۔",
  "units.qtyPrefix": "تعداد:",
  "units.costLayers": "لاگت کے مراحل",
  "units.costPrefix": "لاگت:",
  "units.tapForDetails": "تفصیل کے لیے ٹیپ کریں",
  "units.netProfit": "خالص منافع",
  "units.estMargin": "متوقع منافع",
  "units.newDialogTitle": "نیا یونٹ یا پاس تھرو بکنگ",
  "units.newDialogDesc":
    "فرنیچر آئٹمز، ریفربش کام، سپلائر بکنگ یا خام مال کی تفصیلات درج کریں۔",
  "units.modeLabel": "قسم",
  "units.titleLabel": "سامان کا نام",
  "units.titlePlaceholder": "مثلاً 3 ڈور شیشم الماری",
  "units.tagOptional": "کوڈ (اختیاری)",
  "units.tagAuto": "خودکار",
  "units.attachedOnSave": "محفوظ کرنے پر خود منسلک ہو جائے گی",
  "units.compressingUpload": "تصویر کمپریس اور اپ لوڈ ہو رہی ہے...",
  "units.snapCoverPhoto": "تصویر کھینچیں یا اپ لوڈ کریں (آٹو WebP)",
  "units.qty": "تعداد",
  "units.unitMeasure": "اکائی",
  "units.lowAlert": "کم الرٹ",
  "units.expectedSalePrice": "متوقع فروخت قیمت (روپے)",
  "units.sourceShopSupplier": "سپلائر / اصل دکان",
  "units.supplierOptional": "سپلائر پارٹی (اختیاری)",
  "units.customerBookingFor": "کس گاہک کی بکنگ ہے",
  "units.selectCustomerOptional": "گاہک منتخب کریں (اختیاری)",
  "units.passThroughCostTitle":
    "سپلائر خریداری لاگت (خودکار ادائیگی کھاتہ بنے گا)",
  "units.initialCostTitle": "ابتدائی خریداری لاگت (اختیاری — کھاتے میں درج ہوگی)",
  "units.costAmountPlaceholder": "لاگت رقم (روپے)",
  "units.paidCash": "نقد ادائیگی",
  "units.onCredit": "ادھار پر",
  "units.paidByPrefix": "ادائیگی بذریعہ:",
  "units.notesDetails": "نوٹس / تفصیل (اختیاری)",
  "units.notesPlaceholder": "لکڑی، سائز، رنگ یا آرڈر کی تفصیل",
  "units.createUnitBtn": "یونٹ محفوظ کریں",
  "units.photos": "تصاویر",
  "units.addPhoto": "تصویر لگائیں",
  "units.noPhotos": "ابھی کوئی تصویر نہیں۔ فرنیچر یا بل کی تصویر لگائیں۔",
  "units.quantity": "تعداد",
  "units.totalCost": "کل لاگت",
  "units.soldFor": "فروخت قیمت",
  "units.expectedSale": "متوقع قیمت",
  "units.realizedNetProfit": "حقیقی خالص منافع",
  "units.projectedMargin": "متوقع مارجن",
  "units.logPartnerSplit": "پارٹنر منافع حصہ درج کریں",
  "units.addCostLayer": "لاگت شامل کریں",
  "units.restockConsume": "اسٹاک شامل / استعمال",
  "units.statusLabel": "اسٹیٹس:",
  "units.addCostHeader": "نئی لاگت شامل کریں (کھاتے میں خود درج ہوگی)",
  "units.costLabelPlaceholder": "تفصیل (مثلاً اخروٹ پالش یا شیشہ)",
  "units.paidByWallet": "والٹ سے ادائیگی",
  "units.creditPartyPayable": "ادھار / پارٹی بقایا",
  "units.selectSupplierWorker": "سپلائر یا کاریگر منتخب کریں",
  "units.saveCost": "لاگت محفوظ کریں",
  "units.recordUnitSale": "یونٹ فروخت درج کریں",
  "units.singleWallet": "ایک والٹ",
  "units.splitWallets": "+ والٹس میں تقسیم",
  "units.salePricePkr": "فروخت قیمت (روپے)",
  "units.qtySold": "فروخت تعداد",
  "units.walkInCustomer": "عام گاہک (یا ادھار کے لیے منتخب کریں)",
  "units.receiveInto": "وصولی والٹ:",
  "units.addWalletShort": "+ والٹ شامل کریں",
  "units.posting": "درج ہو رہا ہے...",
  "units.completeSale": "فروخت مکمل کریں",
  "units.restockBtn": "+ نیا اسٹاک",
  "units.consumeBtn": "- استعمال کریں",
  "units.totalCostPkr": "کل لاگت (روپے)",
  "units.allocatedCostOptional": "مختص لاگت (اختیاری)",
  "units.payFrom": "ادائیگی والٹ:",
  "units.generalWorkshopUse": "عام ورکشاپ استعمال (یا یونٹ سے جوڑیں)",
  "units.addStock": "اسٹاک شامل کریں",
  "units.consumeStock": "اسٹاک استعمال کریں",
  "units.layeredCostStack": "مکمل لاگت کی تفصیل",
  "units.costsHiddenRole": "آپ کے رول کے لیے لاگت اور منافع پوشیدہ ہیں۔",
  "units.noCostLayers":
    "ابھی کوئی لاگت شامل نہیں ہوئی۔ خریداری، مرمت، پالش، شیشہ یا فٹنگ درج کریں۔",
  "units.paidVia": "ادائیگی بذریعہ",
  "units.creditPayablePrefix": "ادھار بقایا:",
  "units.internalAllocation": "اندرونی اسٹاک استعمال",

  // People Hub, Parties, Team, Agreements & Settlement
  "people.tabParties": "پارٹیز اور کھاتہ",
  "people.tabAgreements": "معاہدے اور حساب",
  "people.tabTeam": "ٹیم اور لاگ ان",

  "party.addBtn": "نئی پارٹی",
  "party.addDesc":
    "گاہکوں، سپلائرز، کاریگروں، ڈرائیورز یا مالک مکان کا لین دین ریکارڈ کریں برائے",
  "party.nameLabel": "پارٹی کا نام",
  "party.namePlaceholder": "مثلاً ماسٹر فوم ایجنسی یا حاجی طارق",
  "party.typeLabel": "پارٹی کی قسم",
  "party.phoneOptional": "فون نمبر (اختیاری)",
  "party.openingBalance": "ابتدائی بیلنس (روپے)",
  "party.openingHint":
    "مثبت (+) = انہوں نے دکان کو دینے ہیں۔ منفی (-) = دکان نے ان کو دینے ہیں۔",
  "party.notesPlaceholder": "ادھار شرائط، سیکشن یا گاڑی نمبر",
  "party.saveBtn": "پارٹی محفوظ کریں",
  "party.listHeader": "پارٹیز اور لائیو بیلنس",
  "party.totalSuffix": "کل",
  "party.emptyTitle": "اس حصے میں ابھی کوئی پارٹی نہیں",
  "party.emptyDesc":
    "لین دین ٹریک کرنے کے لیے گاہک، سپلائر، پالش ٹیم یا ڈرائیور شامل کریں۔",

  "team.title": "ٹیم اور اختیارات",
  "team.signedInAs": "بطور لاگ ان:",
  "team.addMemberBtn": "نیا ممبر",
  "team.addDrawerTitle": "ممبر شامل کریں یا نیا لاگ ان بنائیں",
  "team.addDrawerDesc":
    "موجودہ صارف کو شامل کریں یا عملے/فیملی کے لیے نیا لاگ ان بنائیں برائے",
  "team.fullName": "پورا نام",
  "team.fullNamePlaceholder": "مثلاً استاد رفیق یا بلال",
  "team.phoneNumber": "فون نمبر",
  "team.emailOptional": "ای میل (اختیاری)",
  "team.starterPassword": "ابتدائی پاس ورڈ (نئے لاگ ان کے لیے لازمی)",
  "team.workspaceRole": "ورک اسپیس رول",
  "team.allowProfitTitle": "منافع دیکھنے کی اجازت",
  "team.allowProfitDesc":
    "اس ورک اسپیس میں خالص منافع اور مارجن دکھائیں",
  "team.scopeNote": "ذمہ داری کی تفصیل (اختیاری)",
  "team.scopePlaceholder": "مثلاً پالش ٹیم یا جیز کیش کسٹوڈین",
  "team.saveMember": "ممبر محفوظ کریں",
  "team.roleScopedAccess": "محدود رسائی",
  "team.custodianScopeDesc":
    "بطور کسٹوڈین آپ صرف اپنے مختص والٹ اور لین دین دیکھ سکتے ہیں۔ مکمل ٹیم مینجمنٹ مالکان کے لیے مخصوص ہے۔",
  "team.contributorScopeDesc":
    "بطور کاریگر/ڈرائیور آپ اپنا کام اور خرچہ دیکھ سکتے ہیں۔ ٹیم مینجمنٹ مالکان کے لیے مخصوص ہے۔",
  "team.assignedScope": "مختص دائرہ کار:",
  "team.workspaceMembers": "ورک اسپیس ممبرز",
  "team.activeSuffix": "فعال",
  "team.platformOwner": "پلیٹ فارم مالک",
  "team.deactivated": "غیر فعال",
  "team.profitVisible": "منافع ظاہر",
  "team.profitHidden": "منافع پوشیدہ",
  "team.scopePrefix": "دائرہ:",
  "team.hideProfit": "منافع چھپائیں",
  "team.allowProfit": "منافع دکھائیں",
  "team.resetPassword": "پاس ورڈ ری سیٹ",
  "team.deactivate": "غیر فعال کریں",
  "team.reactivate": "دوبارہ فعال کریں",
  "team.resetModalTitle": "ممبر کا پاس ورڈ تبدیل کریں",
  "team.resetModalDescPrefix": "نیا عارضی پاس ورڈ مقرر کریں برائے",
  "team.resetModalDescSuffix":
    "ان کے تمام فعال سیشن فوری طور پر لاگ آؤٹ ہو جائیں گے۔",
  "team.newTempPassword": "نیا عارضی پاس ورڈ",
  "team.resetting": "تبدیل ہو رہا ہے...",
  "team.setPassword": "پاس ورڈ مقرر کریں",

  "agr.filterAll": "سب",
  "agr.filterWorkers": "کاریگر",
  "agr.filterDrivers": "ڈرائیورز",
  "agr.filterPartners": "پارٹنرز",
  "agr.newBtn": "نیا معاہدہ",
  "agr.newDesc":
    "کاریگر اجرت، خرچہ اکاؤنٹ، رکشہ ڈرائیور حصہ یا پارٹنر منافع شرائط طے کریں۔",
  "agr.partyLabel": "پارٹی (کاریگر، ڈرائیور یا پارٹنر)",
  "agr.selectParty": "پارٹی منتخب کریں",
  "agr.titleLabel": "معاہدے کا عنوان",
  "agr.titlePlaceholder": "مثلاً ہفتہ وار پالش ٹیم",
  "agr.scopeLabel": "گاڑی / سیکشن / تفصیل",
  "agr.scopePlaceholder": "مثلاً لوڈر رکشہ نمبر 1",
  "agr.modeLabel": "معاہدے کی قسم",
  "agr.cycleLabel": "حساب کا دورانیہ",
  "agr.rateLabel": "اجرت / منافع طریقہ",
  "agr.fixedBase": "مقررہ / بنیادی روپے",
  "agr.profitSplitPct": "منافع فیصد %",
  "agr.enableKharchaTitle": "خرچہ ایڈوانس اکاؤنٹ فعال کریں",
  "agr.enableKharchaDesc":
    "ہفتہ وار یا ماہانہ حساب میں روزانہ خرچہ خودکار منہا ہو جائے گا",
  "agr.termsPlaceholder": "شرائط / نوٹس (اختیاری)",
  "agr.createBtn": "معاہدہ محفوظ کریں",
  "agr.emptyTitle": "اس فلٹر میں ابھی کوئی معاہدہ نہیں",
  "agr.emptyDesc":
    "1-ٹیپ حساب کے لیے کاریگر اجرت، ڈرائیور حصہ یا پارٹنر معاہدہ شامل کریں۔",
  "agr.shopOwes": "دکان نے دینے ہیں",
  "agr.owesShop": "دکان نے لینے ہیں",
  "agr.kharchaBadge": "خرچہ",
  "agr.approvedLogsBadge": "منظور کام",
  "agr.pendingBadge": "زیرِ غور",
  "agr.liveNetBalance": "لائیو خالص بیلنس",
  "agr.logWorkTrip": "کام / ٹرپ درج کریں",

  "settle.title": "حساب برابر کیلکولیٹر",
  "settle.calculating":
    "منظور شدہ کام، لیا گیا خرچہ اور لائیو بیلنس شمار ہو رہا ہے...",
  "settle.recorded": "حساب مکمل محفوظ ہو گیا!",
  "settle.workShare": "کام / حصہ",
  "settle.kharcha": "خرچہ",
  "settle.netSettled": "خالص ادائیگی",
  "settle.shareSlipWhatsApp": "رسید واٹس ایپ پر بھیجیں",
  "settle.approvedLogs": "منظور شدہ کام",
  "settle.netToPay": "قابلِ ادائیگی",
  "settle.netToCollect": "قابلِ وصولی",
  "settle.includedApproved": "شامل منظور شدہ کام",
  "settle.noNewApproved":
    "کوئی نیا منظور کام نہیں — براہِ راست پارٹی کے لائیو بیلنس کا حساب ہو رہا ہے",
  "settle.shopPaysParty": "دکان پارٹی کو دے",
  "settle.partyPaysShop": "پارٹی دکان کو دے",
  "settle.netCashLabel": "خالص نقد ادائیگی / وصولی (روپے)",
  "settle.payFromWallets": "ادائیگی والٹ",
  "settle.receiveIntoWallets": "وصولی والٹ",
  "settle.notePlaceholder": "حساب کا نوٹ (مثلاً جمعہ ہفتہ وار پالش صفائی)",
  "settle.settling": "حساب ہو رہا ہے...",
  "settle.markSettled": "حساب برابر کریں",

  // Plan Hub & Asset Detail Sheet
  "plan.title": "شیڈول، بجٹ اور اثاثے",
  "plan.subtitle": "گھر اور دکان کے مقررہ اخراجات، پگڑی، کرایہ اور مرمت",
  "plan.newScheduleBtn": "نیا شیڈول",
  "plan.newAssetBtn": "نیا اثاثہ / لیز",
  "plan.tabSchedules": "مقررہ اور گھریلو اخراجات",
  "plan.tabAssets": "اثاثے، پگڑی اور کرایہ",
  "plan.dueOverdue": "واجب الادا اور تاخیر شدہ",
  "plan.upcoming": "آنے والے شیڈول",
  "plan.overduePrefix": "تاخیر",
  "plan.daysShort": "دن",
  "plan.dueNow": "آج واجب الادا",
  "plan.snoozed": "مؤخر",
  "plan.defaultWallet": "بنیادی ورک اسپیس والٹ",
  "plan.nextPrefix": "اگلا:",
  "plan.saveAndPost": "محفوظ و درج کریں",
  "plan.confirmPrefix": "تصدیق کریں",
  "plan.snooze1d": "1 دن مؤخر",
  "plan.emptySchedulesTitle": "ابھی کوئی شیڈول موجود نہیں",
  "plan.emptySchedulesDesc":
    "روزانہ جیب خرچ، ہفتہ وار دودھ، ماہانہ راشن، دکان کرایہ یا سالانہ گندم شامل کریں۔",
  "plan.emptyAssetsTitle": "ابھی کوئی اثاثہ یا لیز درج نہیں",
  "plan.emptyAssetsDesc":
    "دکان کی پگڑی، کرایہ، ٹھیکیدار تجدید، فلیکس/بانس مرمت یا لوڈر رکشہ ٹریک کریں۔",
  "plan.upkeepDue": "مرمت درکار",
  "plan.assignedTo": "حوالے:",
  "plan.depositFallback": "ڈپازٹ",
  "plan.rentPrefix": "کرایہ:",
  "plan.perMonth": "/ماہ",
  "plan.eventsSuffix": "واقعات",
  "plan.openTimeline": "تفصیل کھولیں",
  "plan.newScheduleTitle": "نیا مقررہ شیڈول",
  "plan.newScheduleDesc": "وقت آنے پر 1-ٹیپ تصدیقی یاد دہانی حاصل کریں۔",
  "plan.scheduleTitlePlaceholder": "نام (مثلاً ہفتہ وار دودھ یا روزانہ گھریلو خرچ)",
  "plan.kindExpense": "خرچہ",
  "plan.kindTransfer": "والٹ منتقلی",
  "plan.kindIncome": "آمدنی",
  "plan.estimatedPkr": "متوقع رقم (روپے)",
  "plan.everyNDays": "ہر کتنے دن بعد",
  "plan.categoryOptional": "کیٹیگری (اختیاری)",
  "plan.fromPrefix": "از:",
  "plan.toPrefix": "تا:",
  "plan.saveSchedule": "شیڈول محفوظ کریں",
  "plan.newAssetTitle": "نیا اثاثہ، پگڑی یا لیز",
  "plan.newAssetDesc": "پگڑی، کرایہ، تجدید فیس اور مرمت کا ریکارڈ رکھیں۔",
  "plan.assetNamePlaceholder": "نام (مثلاً مین شاپ لیز یا لوڈر رکشہ نمبر 2)",
  "plan.upkeepCyclePlaceholder": "مرمت دورانیہ (ماہ)",
  "plan.depositLabelPlaceholder": "ڈپازٹ نام (مثلاً پگڑی)",
  "plan.depositValuePlaceholder": "ڈپازٹ / قیمت (روپے)",
  "plan.monthlyRentPlaceholder": "ماہانہ کرایہ روپے (اختیاری)",
  "plan.createRentSchedule": "ماہانہ کرایہ شیڈول بھی خودکار بنائیں",
  "plan.saveAsset": "اثاثہ محفوظ کریں",

  "asset.everyMonthsPrefix": "ہر",
  "asset.monthsSuffix": "ماہ",
  "asset.monthlyRent": "ماہانہ کرایہ",
  "asset.loggedEventsTotal": "کل مرمت و واقعات",
  "asset.nextMaintDue": "اگلی مرمت کی تاریخ",
  "asset.logEventBtn": "واقعہ / تجدید / مرمت درج کریں",
  "asset.eventTitlePlaceholder": "تفصیل (مثلاً فلیکس بانس مرمت یا ٹھیکیدار تجدید)",
  "asset.noWalletDeduction": "والٹ سے کٹوتی نہیں",
  "asset.payVia": "ادائیگی بذریعہ",
  "asset.partyOptional": "پارٹی (اختیاری)",
  "asset.receiptReady": "رسید کی تصویر تیار ہے",
  "asset.compressingPhoto": "تصویر کمپریس ہو رہی ہے...",
  "asset.attachPhoto": "رسید / معاہدے کی تصویر لگائیں",
  "asset.saveEvent": "واقعہ محفوظ کریں",
  "asset.timelineTitle": "واقعات کا ریکارڈ",
  "asset.noEvents": "ابھی کوئی واقعہ درج نہیں ہوا۔",
  "asset.via": "بذریعہ",
};

export const DICTIONARIES: Record<AppLocale, Record<I18nKey, string>> = {
  en: EN_DICTIONARY,
  ur: UR_DICTIONARY,
};

export function normalizeLocale(raw?: string | null): AppLocale {
  return raw === "ur" ? "ur" : "en";
}

export function translate(locale: AppLocale, key: I18nKey): string {
  return DICTIONARIES[locale][key] ?? EN_DICTIONARY[key];
}

// Localized enum label maps (EN & natural Pakistani UR)
const ROLE_MAP: Record<AppLocale, Record<WorkspaceRole, string>> = {
  en: {
    PRIMARY_OWNER: "Primary Owner",
    CO_OWNER: "Co-Owner",
    PARTNER: "Partner",
    MANAGER: "Manager",
    SALESMAN: "Salesman",
    CUSTODIAN: "Custodian",
    CONTRIBUTOR: "Contributor",
  },
  ur: {
    PRIMARY_OWNER: "اصل مالک",
    CO_OWNER: "شریک مالک",
    PARTNER: "پارٹنر",
    MANAGER: "مینیجر",
    SALESMAN: "سیلزمین",
    CUSTODIAN: "کسٹوڈین",
    CONTRIBUTOR: "کاریگر / ڈرائیور",
  },
};

const WS_TYPE_MAP: Record<AppLocale, Record<WorkspaceType, string>> = {
  en: {
    BUSINESS: "Business",
    BRANCH: "Branch",
    GODOWN: "Godown",
    HOME: "Home",
    PERSONAL: "Personal",
  },
  ur: {
    BUSINESS: "کاروبار",
    BRANCH: "برانچ",
    GODOWN: "گودام",
    HOME: "گھر",
    PERSONAL: "ذاتی",
  },
};

const TEMPLATE_MAP: Record<AppLocale, Record<WorkspaceTemplate, string>> = {
  en: {
    FURNITURE_SHOP: "Furniture Shop",
    HOME_HOUSEHOLD: "Home & Household",
    RETAIL_GENERAL: "General Retail",
    WORKSHOP_FLEET: "Workshop & Fleet",
    CUSTOM: "Custom / Personal",
  },
  ur: {
    FURNITURE_SHOP: "فرنیچر شاپ",
    HOME_HOUSEHOLD: "گھر اور گھریلو اخراجات",
    RETAIL_GENERAL: "جنرل ریٹیل شاپ",
    WORKSHOP_FLEET: "ورکشاپ اور لوڈر فلیٹ",
    CUSTOM: "کسٹم / ذاتی",
  },
};

const WALLET_TYPE_MAP: Record<AppLocale, Record<WalletType, string>> = {
  en: {
    CASH_HAND: "Cash in Hand",
    SHOP_TILL: "Shop Till",
    BANK: "Bank Account",
    MOBILE_WALLET: "JazzCash / EasyPaisa",
    CUSTODIAN_EXTERNAL: "External Custodian",
  },
  ur: {
    CASH_HAND: "ہاتھ میں نقد",
    SHOP_TILL: "دکان کا گلہ",
    BANK: "بینک اکاؤنٹ",
    MOBILE_WALLET: "جیز کیش / ایزی پیسہ",
    CUSTODIAN_EXTERNAL: "بیرونی کسٹوڈین",
  },
};

const PARTY_TYPE_MAP: Record<AppLocale, Record<PartyType, string>> = {
  en: {
    CUSTOMER: "Customer",
    SUPPLIER: "Supplier",
    WORKER: "Worker",
    PARTNER: "Partner",
    DRIVER: "Driver",
    LANDLORD: "Landlord",
    PERSONAL: "Personal",
  },
  ur: {
    CUSTOMER: "گاہک",
    SUPPLIER: "سپلائر",
    WORKER: "کاریگر",
    PARTNER: "پارٹنر",
    DRIVER: "ڈرائیور",
    LANDLORD: "مالک مکان",
    PERSONAL: "ذاتی",
  },
};

const UNIT_MODE_MAP: Record<AppLocale, Record<UnitMode, string>> = {
  en: {
    STOCK: "Ready Stock",
    REFURBISH: "Refurbish",
    MANUFACTURED: "Manufactured",
    PASS_THROUGH: "Pass-Through",
    RAW_MATERIAL: "Raw Material",
  },
  ur: {
    STOCK: "تیار اسٹاک",
    REFURBISH: "ریفربش / مرمت",
    MANUFACTURED: "تیار کردہ",
    PASS_THROUGH: "پاس تھرو بکنگ",
    RAW_MATERIAL: "خام مال",
  },
};

const UNIT_STATUS_MAP: Record<AppLocale, Record<UnitStatus, string>> = {
  en: {
    DRAFT: "Draft",
    IN_PROGRESS: "In Progress",
    READY: "Ready",
    BOOKED: "Booked",
    SOLD: "Sold",
    ARCHIVED: "Archived",
  },
  ur: {
    DRAFT: "ڈرافٹ",
    IN_PROGRESS: "تیاری میں",
    READY: "تیار",
    BOOKED: "بک شدہ",
    SOLD: "فروخت شدہ",
    ARCHIVED: "محفوظ شدہ",
  },
};

const UNIT_COST_MAP: Record<AppLocale, Record<UnitCostType, string>> = {
  en: {
    PURCHASE: "Purchase",
    REPAIR: "Repair",
    POLISH: "Polish",
    MIRROR: "Mirror / Glass",
    FITTINGS: "Fittings & Locks",
    TRANSPORT: "Transport",
    RAW_MATERIAL: "Raw Material",
    PASS_THROUGH_SOURCE: "Pass-Through Source",
    OTHER: "Other",
  },
  ur: {
    PURCHASE: "خریداری",
    REPAIR: "مرمت",
    POLISH: "پالش",
    MIRROR: "شیشہ / آئینہ",
    FITTINGS: "فٹنگ اور تالے",
    TRANSPORT: "کرایہ / ٹرانسپورٹ",
    RAW_MATERIAL: "خام مال",
    PASS_THROUGH_SOURCE: "سپلائر سورس",
    OTHER: "دیگر",
  },
};

const AGREEMENT_KIND_MAP: Record<AppLocale, Record<AgreementKind, string>> = {
  en: {
    IN_HOUSE_WORKER: "In-House Worker",
    ON_DEMAND_TEAM: "On-Demand Team",
    ASSOCIATED_TEAM: "Associated Team",
    FLEET_DRIVER: "Fleet Driver",
    PARTNER_UNIT_SPLIT: "Unit Profit Partner",
    PARTNER_BRANCH_SPLIT: "Branch Split Partner",
  },
  ur: {
    IN_HOUSE_WORKER: "دکان کا کاریگر",
    ON_DEMAND_TEAM: "آن ڈیمانڈ ٹیم",
    ASSOCIATED_TEAM: "منسلک ٹیم",
    FLEET_DRIVER: "لوڈر ڈرائیور",
    PARTNER_UNIT_SPLIT: "یونٹ منافع پارٹنر",
    PARTNER_BRANCH_SPLIT: "برانچ منافع پارٹنر",
  },
};

const RATE_TYPE_MAP: Record<AppLocale, Record<AgreementRateType, string>> = {
  en: {
    PER_PIECE: "Per Piece / Job",
    FIXED_DAILY: "Fixed Daily",
    FIXED_MONTHLY: "Fixed Monthly",
    PERCENT_PROFIT: "% Profit Split",
    HYBRID_RENT_PLUS_SPLIT: "Rent + % Split",
  },
  ur: {
    PER_PIECE: "فی پیس / کام",
    FIXED_DAILY: "مقررہ روزانہ",
    FIXED_MONTHLY: "مقررہ ماہانہ",
    PERCENT_PROFIT: "% منافع حصہ",
    HYBRID_RENT_PLUS_SPLIT: "کرایہ + % منافع",
  },
};

const CYCLE_MAP: Record<AppLocale, Record<SettlementCycle, string>> = {
  en: {
    ON_DEMAND: "On Demand",
    DAILY: "Daily",
    WEEKLY: "Weekly",
    MONTHLY: "Monthly",
  },
  ur: {
    ON_DEMAND: "کام کے وقت",
    DAILY: "روزانہ",
    WEEKLY: "ہفتہ وار",
    MONTHLY: "ماہانہ",
  },
};

const WORK_LOG_STATUS_MAP: Record<AppLocale, Record<WorkLogStatus, string>> = {
  en: {
    PENDING: "Pending Approval",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    SETTLED: "Settled",
  },
  ur: {
    PENDING: "منظوری کے منتظر",
    APPROVED: "منظور شدہ",
    REJECTED: "مسترد",
    SETTLED: "حساب برابر",
  },
};

const CADENCE_MAP: Record<AppLocale, Record<ScheduleCadence, string>> = {
  en: {
    DAILY: "Daily",
    WEEKLY: "Weekly",
    MONTHLY: "Monthly",
    YEARLY: "Yearly",
    CUSTOM_DAYS: "Custom Days",
  },
  ur: {
    DAILY: "روزانہ",
    WEEKLY: "ہفتہ وار",
    MONTHLY: "ماہانہ",
    YEARLY: "سالانہ",
    CUSTOM_DAYS: "مخصوص دن",
  },
};

const ASSET_TYPE_MAP: Record<AppLocale, Record<AssetType, string>> = {
  en: {
    SHOP_LEASE: "Shop Lease / Pagri",
    VEHICLE: "Fleet Vehicle",
    PROPERTY: "Home / Property",
    EQUIPMENT: "Equipment",
  },
  ur: {
    SHOP_LEASE: "دکان لیز / پگڑی",
    VEHICLE: "لوڈر گاڑی",
    PROPERTY: "گھر / پراپرٹی",
    EQUIPMENT: "مشینری / آلات",
  },
};

const ASSET_EVENT_MAP: Record<AppLocale, Record<AssetEventType, string>> = {
  en: {
    PAGRI_DEPOSIT: "Pagri / Security Deposit",
    THEKEDAR_RENEWAL: "Thekedar / Renewal Fee",
    MAINTENANCE: "Maintenance / Upkeep",
    RENT_PAYMENT: "Rent Payment",
    INSPECTION: "Inspection",
    OTHER: "Other",
  },
  ur: {
    PAGRI_DEPOSIT: "پگڑی / سکیورٹی ڈپازٹ",
    THEKEDAR_RENEWAL: "ٹھیکیدار / تجدید فیس",
    MAINTENANCE: "مرمت اور دیکھ بھال",
    RENT_PAYMENT: "کرایہ ادائیگی",
    INSPECTION: "معائنہ",
    OTHER: "دیگر",
  },
};

export function getRoleLabel(locale: AppLocale, role: WorkspaceRole): string {
  return ROLE_MAP[locale][role];
}
export function getWorkspaceTypeLabel(
  locale: AppLocale,
  type: WorkspaceType
): string {
  return WS_TYPE_MAP[locale][type];
}
export function getTemplateLabel(
  locale: AppLocale,
  tpl: WorkspaceTemplate
): string {
  return TEMPLATE_MAP[locale][tpl];
}
export function getWalletTypeLabel(
  locale: AppLocale,
  type: WalletType
): string {
  return WALLET_TYPE_MAP[locale][type];
}
export function getPartyTypeLabel(locale: AppLocale, type: PartyType): string {
  return PARTY_TYPE_MAP[locale][type];
}
export function getUnitModeLabel(locale: AppLocale, mode: UnitMode): string {
  return UNIT_MODE_MAP[locale][mode];
}
export function getUnitStatusLabel(
  locale: AppLocale,
  status: UnitStatus
): string {
  return UNIT_STATUS_MAP[locale][status];
}
export function getUnitCostTypeLabel(
  locale: AppLocale,
  costType: UnitCostType
): string {
  return UNIT_COST_MAP[locale][costType];
}
export function getAgreementKindLabel(
  locale: AppLocale,
  kind: AgreementKind
): string {
  return AGREEMENT_KIND_MAP[locale][kind];
}
export function getRateTypeLabel(
  locale: AppLocale,
  rateType: AgreementRateType
): string {
  return RATE_TYPE_MAP[locale][rateType];
}
export function getSettlementCycleLabel(
  locale: AppLocale,
  cycle: SettlementCycle
): string {
  return CYCLE_MAP[locale][cycle];
}
export function getWorkLogStatusLabel(
  locale: AppLocale,
  status: WorkLogStatus
): string {
  return WORK_LOG_STATUS_MAP[locale][status];
}
export function getScheduleCadenceLabel(
  locale: AppLocale,
  cadence: ScheduleCadence
): string {
  return CADENCE_MAP[locale][cadence];
}
export function getAssetTypeLabel(locale: AppLocale, type: AssetType): string {
  return ASSET_TYPE_MAP[locale][type];
}
const TX_KIND_MAP: Record<AppLocale, Record<TransactionKind, string>> = {
  en: {
    INCOME: "Sale / Income",
    EXPENSE: "Expense",
    TRANSFER: "Transfer",
    ADVANCE_KHARCHA: "Kharcha Advance",
    SETTLEMENT: "Settlement",
    ADJUSTMENT: "Adjustment / Reversal",
  },
  ur: {
    INCOME: "فروخت / آمدنی",
    EXPENSE: "خرچہ",
    TRANSFER: "رقم منتقلی",
    ADVANCE_KHARCHA: "ایڈوانس خرچہ",
    SETTLEMENT: "حساب برابر",
    ADJUSTMENT: "ترمیم / واپسی",
  },
};

export function getTxKindLabel(
  locale: AppLocale,
  kind: TransactionKind
): string {
  return TX_KIND_MAP[locale][kind];
}

export function getAssetEventTypeLabel(
  locale: AppLocale,
  eventType: AssetEventType
): string {
  return ASSET_EVENT_MAP[locale][eventType];
}
