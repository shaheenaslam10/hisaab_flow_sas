import type { TransactionKind } from "@/generated/prisma/client";
import type { DraftTransaction } from "@/lib/plan-types";

export interface DraftWorkspaceContext {
  wallets: Array<{ id: string; name: string }>;
  parties: Array<{ id: string; name: string; type: string }>;
  categories: Array<{ id: string; name: string; kind: string }>;
}

function extractAmount(text: string): number | null {
  // Match forms like "2.5k", "2k", "1.5 hazar", "Rs. 2,800", "2800"
  const kMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:k\b|hazar\b|thousand\b)/i);
  if (kMatch) {
    const val = Number(kMatch[1]);
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1000 * 100) / 100;
  }

  const numMatches = text.match(/\b\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\b|\b\d+(?:\.\d{1,2})?\b/g);
  if (!numMatches) return null;

  const candidates = numMatches
    .map((m) => Number(m.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n >= 10 && n <= 100000000);

  if (candidates.length === 0) {
    const anyPos = numMatches
      .map((m) => Number(m.replace(/,/g, "")))
      .filter((n) => Number.isFinite(n) && n > 0);
    return anyPos[0] ?? null;
  }

  return candidates[0];
}

function detectKind(lower: string): TransactionKind {
  if (/\b(kharcha|advance|karcha|pock?et\s*money|allowance\s+to\s+worker)\b/i.test(lower)) {
    return "ADVANCE_KHARCHA";
  }
  if (/\b(transfer|bheja|bheje|moved|deposit|handover|shift)\b/i.test(lower)) {
    return "TRANSFER";
  }
  if (/\b(settle|settlement|hisab|hisaab|clear\s*due|paid\s*due|vasool)\b/i.test(lower)) {
    return "SETTLEMENT";
  }
  if (/\b(sale|sold|becha|bechi|income|received|mila|mili|booking|payment\s*from)\b/i.test(lower)) {
    return "INCOME";
  }
  return "EXPENSE";
}

function tokenize(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3);
}

function findBestMatch<T extends { id: string; name: string }>(
  lowerText: string,
  items: T[],
  excludeId?: string
): T | null {
  let best: T | null = null;
  let bestScore = 0;

  for (const item of items) {
    if (excludeId && item.id === excludeId) continue;
    const itemLower = item.name.toLowerCase();
    if (lowerText.includes(itemLower)) {
      return item;
    }

    const tokens = tokenize(item.name);
    let score = 0;
    for (const token of tokens) {
      if (lowerText.includes(token)) {
        score += token.length;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return bestScore >= 3 ? best : null;
}

const CATEGORY_ALIASES: Array<{ pattern: RegExp; hints: string[] }> = [
  { pattern: /\b(milk|doodh|dudh)\b/i, hints: ["milk"] },
  { pattern: /\b(rashan|ration|grocery|groceries|sabzi|atta)\b/i, hints: ["rashan"] },
  { pattern: /\b(pamper|pampers|diaper|baby)\b/i, hints: ["pampers"] },
  { pattern: /\b(hen|hens|murgi|bird|animal|feed|dana)\b/i, hints: ["feed", "animals"] },
  { pattern: /\b(gandum|wheat|chawal|rice)\b/i, hints: ["gandum"] },
  { pattern: /\b(polish|lacquer|varnish)\b/i, hints: ["polish"] },
  { pattern: /\b(mirror|sheesha|glass)\b/i, hints: ["mirror"] },
  { pattern: /\b(lock|locks|handle|handles|fitting|fittings|hinge)\b/i, hints: ["fittings"] },
  { pattern: /\b(rent|kiraya|pagri|thekedar)\b/i, hints: ["rent", "pagri"] },
  { pattern: /\b(fuel|petrol|diesel|rickshaw|kiraya|delivery|transport)\b/i, hints: ["transport", "fuel"] },
  { pattern: /\b(bill|bijli|electricity|gas|internet|wapda)\b/i, hints: ["utility", "bills"] },
  { pattern: /\b(kharcha|advance)\b/i, hints: ["kharcha"] },
  { pattern: /\b(sale|sold|becha|bed|wardrobe|sofa|table)\b/i, hints: ["sale"] },
];

function findCategoryByAlias(
  lowerText: string,
  categories: DraftWorkspaceContext["categories"]
): string | null {
  const direct = findBestMatch(lowerText, categories);
  if (direct) return direct.id;

  for (const entry of CATEGORY_ALIASES) {
    if (entry.pattern.test(lowerText)) {
      const matched = categories.find((c) => {
        const nameLower = c.name.toLowerCase();
        return entry.hints.some((h) => nameLower.includes(h));
      });
      if (matched) return matched.id;
    }
  }

  return null;
}

function buildCleanTitle(
  rawText: string,
  kind: TransactionKind,
  partyName: string | null,
  categoryName: string | null
): string {
  const trimmed = rawText.trim();
  if (trimmed.length >= 3 && trimmed.length <= 80) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  if (kind === "ADVANCE_KHARCHA" && partyName) {
    return `Kharcha to ${partyName}`;
  }
  if (categoryName && partyName) {
    return `${categoryName} — ${partyName}`;
  }
  if (categoryName) return categoryName;
  if (partyName) return `${kind.charAt(0) + kind.slice(1).toLowerCase()} — ${partyName}`;
  return "Quick Ledger Entry";
}

export function parseLocalDraft(
  text: string,
  ctx: DraftWorkspaceContext
): DraftTransaction {
  const cleaned = text.trim();
  const lower = cleaned.toLowerCase();

  const amount = extractAmount(cleaned);
  const kind = detectKind(lower);
  const matchedParty = findBestMatch(lower, ctx.parties);
  const matchedWallet = findBestMatch(lower, ctx.wallets);
  const secondWallet =
    kind === "TRANSFER"
      ? findBestMatch(lower, ctx.wallets, matchedWallet?.id)
      : null;

  const categoryId = findCategoryByAlias(lower, ctx.categories);
  const categoryName =
    ctx.categories.find((c) => c.id === categoryId)?.name ?? null;

  let confidence = 0.55;
  if (amount !== null) confidence += 0.2;
  if (matchedParty || categoryId) confidence += 0.15;
  if (matchedWallet) confidence += 0.08;

  return {
    kind,
    title: buildCleanTitle(
      cleaned,
      kind,
      matchedParty?.name ?? null,
      categoryName
    ),
    totalAmount: amount !== null ? amount.toFixed(2) : "",
    walletId: matchedWallet?.id ?? ctx.wallets[0]?.id ?? null,
    toWalletId:
      kind === "TRANSFER"
        ? secondWallet?.id ??
          ctx.wallets.find((w) => w.id !== (matchedWallet?.id ?? ctx.wallets[0]?.id))
            ?.id ??
          null
        : null,
    partyId: matchedParty?.id ?? null,
    categoryId,
    notes: cleaned.length > 0 ? cleaned.slice(0, 240) : null,
    confidence: Math.min(0.98, Number(confidence.toFixed(2))),
    source: "smart-local",
  };
}
