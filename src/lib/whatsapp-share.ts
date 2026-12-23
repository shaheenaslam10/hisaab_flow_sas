import type { SettlementDirection } from "@/generated/prisma/client";
import type { KhattaEntryDTO } from "@/lib/khatta-types";

function formatRs(amount: string | number): string {
  const num = Math.abs(Number(amount) || 0);
  return `Rs. ${num.toLocaleString("en-PK", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateCompact(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function sanitizeWhatsAppPhone(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/[^\d]/g, "");
  if (!digits) return "";
  // Convert local Pakistani 03xxxxxxxxx to international 923xxxxxxxxx
  if (digits.startsWith("03") && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  text: string
): string {
  const cleaned = sanitizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(text);
  return cleaned
    ? `https://wa.me/${cleaned}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function formatPartyKhattaWhatsApp(params: {
  workspaceName: string;
  partyName: string;
  from?: string | null;
  to?: string | null;
  closingBalance: string;
  entries: KhattaEntryDTO[];
}): string {
  const closingNum = Number(params.closingBalance) || 0;
  const balanceLine =
    closingNum > 0
      ? `Net Receivable (Lena Hai): ${formatRs(closingNum)}`
      : closingNum < 0
        ? `Net Payable (Dena Hai): ${formatRs(Math.abs(closingNum))}`
        : "Net Balance: Rs. 0 (Hisab Barabar / Settled)";

  const rangeLabel =
    params.from || params.to
      ? `${params.from ? formatDateCompact(params.from) : "Start"} to ${params.to ? formatDateCompact(params.to) : "Today"}`
      : "All Time";

  const recentEntries = params.entries.slice(-5);
  const entryLines =
    recentEntries.length > 0
      ? recentEntries.map((entry) => {
          const deb = Number(entry.debit) || 0;
          const cred = Number(entry.credit) || 0;
          const side = deb > 0 ? `+${formatRs(deb)}` : `-${formatRs(cred)}`;
          const unitTag = entry.unitCode ? ` [${entry.unitCode}]` : "";
          return `• ${formatDateCompact(entry.occurredAt)} — ${entry.title}${unitTag}: ${side}`;
        })
      : ["• No posted entries in this period"];

  return [
    `*${params.workspaceName} — Khatta Statement*`,
    `Party: *${params.partyName}*`,
    `Period: ${rangeLabel}`,
    "",
    "Recent Entries:",
    ...entryLines,
    "",
    `*${balanceLine}*`,
    "Shared via HisaabFlow",
  ].join("\n");
}

export function formatSettlementSlipWhatsApp(params: {
  workspaceName: string;
  partyName: string;
  agreementTitle?: string;
  approvedLogsTotal: string;
  kharchaDeducted: string;
  netPaidAmount: string;
  priorBalanceAmount?: string | null;
  rentComponent?: string | null;
  extraFixedComponent?: string | null;
  profitSharePct?: string | null;
  locale?: "en" | "ur";
  direction: SettlementDirection;
  settledAt: string;
  notes?: string | null;
}): string {
  const ur = params.locale === "ur";
  const dirLabel =
    params.direction === "WORKSPACE_PAID_PARTY"
      ? ur
        ? "ادائیگی (پارٹی کو ادا کیا)"
        : "Paid to Party (Adaiygi)"
      : ur
        ? "وصولی (پارٹی سے وصول کیا)"
        : "Received from Party (Vasooli)";

  const approvedNum = Number(params.approvedLogsTotal) || 0;
  const kharchaNum = Number(params.kharchaDeducted) || 0;
  const netNum = Number(params.netPaidAmount) || 0;
  const computedPrior =
    params.priorBalanceAmount !== undefined && params.priorBalanceAmount !== null
      ? Number(params.priorBalanceAmount) || 0
      : Math.round((netNum - (approvedNum - kharchaNum)) * 100) / 100;

  const rentNum = Number(params.rentComponent ?? "0") || 0;
  const extraNum = Number(params.extraFixedComponent ?? "0") || 0;
  const hasHybridBreakdown = rentNum > 0 || extraNum > 0;
  const profitSharePortion = hasHybridBreakdown
    ? Math.max(0, Math.round((approvedNum - (rentNum + extraNum)) * 100) / 100)
    : 0;

  const hybridLines: string[] = [];
  if (hasHybridBreakdown) {
    if (rentNum > 0) {
      hybridLines.push(
        ur
          ? `  - دکان کرایہ حصہ: ${formatRs(rentNum)}`
          : `  - Shop Rent: ${formatRs(rentNum)}`
      );
    }
    if (extraNum > 0) {
      hybridLines.push(
        ur
          ? `  - اضافی مقررہ رقم: ${formatRs(extraNum)}`
          : `  - Extra Fixed Amount: ${formatRs(extraNum)}`
      );
    }
    if (profitSharePortion > 0) {
      const pctSuffix = params.profitSharePct
        ? ` (${Number(params.profitSharePct)}%)`
        : "";
      hybridLines.push(
        ur
          ? `  - منافع کا حصہ${pctSuffix}: ${formatRs(profitSharePortion)}`
          : `  - Profit Share${pctSuffix}: ${formatRs(profitSharePortion)}`
      );
    }
  }

  const lines = [
    ur
      ? `*${params.workspaceName} — حساب سلپ*`
      : `*${params.workspaceName} — Settlement Slip*`,
    ur ? `نام: *${params.partyName}*` : `Name: *${params.partyName}*`,
    ...(params.agreementTitle
      ? [ur ? `معاہدہ: ${params.agreementTitle}` : `Agreement: ${params.agreementTitle}`]
      : []),
    `${ur ? "تاریخ" : "Date"}: ${formatDateCompact(params.settledAt)}`,
    "",
    ur
      ? `• منظور شدہ کام / کل حصہ: ${formatRs(params.approvedLogsTotal)}`
      : `• Approved Work / Share: ${formatRs(params.approvedLogsTotal)}`,
    ...hybridLines,
    ...(Math.abs(computedPrior) > 0.01
      ? [
          ur
            ? `• سابقہ بقایا بیلنس: ${computedPrior >= 0 ? "+" : "-"}${formatRs(Math.abs(computedPrior))}`
            : `• Previous Carried Balance: ${computedPrior >= 0 ? "+" : "-"}${formatRs(Math.abs(computedPrior))}`,
        ]
      : []),
    ur
      ? `• خرچہ / ایڈوانس کٹوتی: ${formatRs(params.kharchaDeducted)}`
      : `• Kharcha / Advance Deducted: ${formatRs(params.kharchaDeducted)}`,
    `• *${dirLabel}: ${formatRs(params.netPaidAmount)}*`,
  ];

  if (params.notes) {
    lines.push(`${ur ? "نوٹ" : "Note"}: ${params.notes}`);
  }

  lines.push("", ur ? "حساب فلو کے ذریعے شیئر کیا گیا" : "Shared via HisaabFlow");
  return lines.join("\n");
}

export function formatSalesInvoiceWhatsApp(params: {
  workspaceName: string;
  invoiceNumber: string;
  issuedAt: string;
  customerName?: string | null;
  items: Array<{
    description: string;
    quantity: string | number;
    unitPrice: string | number;
    lineTotal: string | number;
  }>;
  subtotal: string | number;
  discountAmount: string | number;
  totalAmount: string | number;
  paidAmount: string | number;
  dueAmount: string | number;
  notes?: string | null;
}): string {
  const discountNum = Number(params.discountAmount) || 0;
  const dueNum = Number(params.dueAmount) || 0;

  const itemLines = params.items.map(
    (item, idx) =>
      `${idx + 1}. ${item.description} (${item.quantity} × ${formatRs(item.unitPrice)}) = ${formatRs(item.lineTotal)}`
  );

  const lines = [
    `*${params.workspaceName} — Invoice ${params.invoiceNumber}*`,
    `Date: ${formatDateCompact(params.issuedAt)}`,
    ...(params.customerName ? [`Customer: *${params.customerName}*`] : []),
    "",
    ...itemLines,
    "",
    `Subtotal: ${formatRs(params.subtotal)}`,
    ...(discountNum > 0 ? [`Discount: -${formatRs(discountNum)}`] : []),
    `*Net Total: ${formatRs(params.totalAmount)}*`,
    `Paid: ${formatRs(params.paidAmount)}`,
    ...(dueNum > 0
      ? [`*Balance Due (Baqaya): ${formatRs(dueNum)}*`]
      : ["Status: *PAID IN FULL*"]),
  ];

  if (params.notes) {
    lines.push(`Note: ${params.notes}`);
  }

  lines.push("", "Thank you! — Shared via HisaabFlow");
  return lines.join("\n");
}

export function formatWorkspaceInviteWhatsApp(params: {
  workspaceName: string;
  roleLabel: string;
  inviteUrl: string;
  locale?: "en" | "ur";
}): string {
  if (params.locale === "ur") {
    return [
      `السلام علیکم! آپ کو *${params.workspaceName}* میں بطور *${params.roleLabel}* شامل ہونے کی دعوت دی گئی ہے۔`,
      "",
      `شامل ہونے کے لیے اس لنک پر کلک کریں:`,
      params.inviteUrl,
      "",
      "HisaabFlow",
    ].join("\n");
  }
  return [
    `Assalam-o-Alaikum! You're invited to join *${params.workspaceName}* on HisaabFlow as *${params.roleLabel}*.`,
    "",
    `Tap this link to accept and set up your login:`,
    params.inviteUrl,
  ].join("\n");
}
