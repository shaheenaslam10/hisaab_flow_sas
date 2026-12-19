import { z } from "zod";
import { TransactionKind } from "@/generated/prisma/client";
import {
  parseLocalDraft,
  type DraftWorkspaceContext,
} from "@/lib/local-draft-parser";
import type { DraftTransaction } from "@/lib/plan-types";

const aiDraftSchema = z.object({
  kind: z.nativeEnum(TransactionKind),
  title: z.string().trim().min(1).max(140),
  totalAmount: z.union([z.string(), z.number()]).transform((val) => {
    const num = Number(val);
    return Number.isFinite(num) && num > 0 ? num.toFixed(2) : "";
  }),
  walletId: z.string().nullable().optional(),
  toWalletId: z.string().nullable().optional(),
  partyId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export interface GenerateDraftInput {
  text?: string;
  imageBase64?: string;
  imageMimeType?: string;
  allowLiveAi?: boolean;
  context: DraftWorkspaceContext;
}

export async function generateTransactionDraft(
  input: GenerateDraftInput
): Promise<DraftTransaction> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const hasImage = Boolean(input.imageBase64 && input.imageMimeType);

  if (apiKey && input.allowLiveAi !== false) {
    try {
      const compactContext = {
        wallets: input.context.wallets.map((w) => ({ id: w.id, name: w.name })),
        parties: input.context.parties.map((p) => ({
          id: p.id,
          name: p.name,
          type: p.type,
        })),
        categories: input.context.categories.map((c) => ({
          id: c.id,
          name: c.name,
          kind: c.kind,
        })),
      };

      const promptText = [
        "Extract a structured PKR financial transaction draft from the user's English/Roman-Urdu text or receipt photo.",
        "Return ONLY valid JSON with keys: kind (INCOME|EXPENSE|TRANSFER|ADVANCE_KHARCHA|SETTLEMENT), title, totalAmount (numeric string), walletId (exact id from wallets or null), toWalletId (exact id or null, only for TRANSFER), partyId (exact id from parties or null), categoryId (exact id from categories or null), notes (short string or null), confidence (0..1).",
        `Workspace IDs: ${JSON.stringify(compactContext)}`,
        input.text ? `User text: ${input.text}` : "Read the attached receipt image.",
      ].join("\n");

      const parts: Array<Record<string, unknown>> = [{ text: promptText }];
      if (hasImage && input.imageBase64 && input.imageMimeType) {
        parts.push({
          inline_data: {
            mime_type: input.imageMimeType,
            data: input.imageBase64,
          },
        });
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(12000),
        }
      );

      if (response.ok) {
        const json = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = aiDraftSchema.parse(JSON.parse(rawText));
          const validWalletIds = new Set(input.context.wallets.map((w) => w.id));
          const validPartyIds = new Set(input.context.parties.map((p) => p.id));
          const validCategoryIds = new Set(
            input.context.categories.map((c) => c.id)
          );

          return {
            kind: parsed.kind,
            title: parsed.title,
            totalAmount: parsed.totalAmount,
            walletId:
              parsed.walletId && validWalletIds.has(parsed.walletId)
                ? parsed.walletId
                : null,
            toWalletId:
              parsed.toWalletId && validWalletIds.has(parsed.toWalletId)
                ? parsed.toWalletId
                : null,
            partyId:
              parsed.partyId && validPartyIds.has(parsed.partyId)
                ? parsed.partyId
                : null,
            categoryId:
              parsed.categoryId && validCategoryIds.has(parsed.categoryId)
                ? parsed.categoryId
                : null,
            notes: parsed.notes ?? null,
            confidence: parsed.confidence ?? 0.9,
            source: "ai",
          };
        }
      }
    } catch {
      // Fall back cleanly to zero-key local parser
    }
  }

  return parseLocalDraft(
    input.text ?? (hasImage ? "Scanned receipt expense" : ""),
    input.context
  );
}
