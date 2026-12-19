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
  direction: SettlementDirection;
  settledAt: string;
  notes?: string | null;
}): string {
  const dirLabel =
    params.direction === "WORKSPACE_PAID_PARTY"
      ? "Paid to Party (Adaiygi)"
      : "Received from Party (Vasooli)";

  const lines = [
    `*${params.workspaceName} — Settlement Slip*`,
    `Name: *${params.partyName}*`,
    ...(params.agreementTitle ? [`Agreement: ${params.agreementTitle}`] : []),
    `Date: ${formatDateCompact(params.settledAt)}`,
    "",
    `• Approved Work / Share: ${formatRs(params.approvedLogsTotal)}`,
    `• Kharcha / Advance Deducted: ${formatRs(params.kharchaDeducted)}`,
    `• *${dirLabel}: ${formatRs(params.netPaidAmount)}*`,
  ];

  if (params.notes) {
    lines.push(`Note: ${params.notes}`);
  }

  lines.push("", "Shared via HisaabFlow");
  return lines.join("\n");
}
