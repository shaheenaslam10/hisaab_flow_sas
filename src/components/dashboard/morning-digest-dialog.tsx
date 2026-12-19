"use client";

import * as React from "react";
import { Check, Copy, MessageCircle, Sunrise } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";
import type { DailyDigestPayload } from "@/lib/digest";
import type { AppLocale } from "@/lib/i18n";
import { formatPKR } from "@/lib/ledger-types";
import { buildWhatsAppUrl } from "@/lib/whatsapp-share";

export function MorningDigestDialog({
  open,
  onOpenChange,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
}) {
  const { locale: appLocale, t } = useLanguage();
  const [digestLocale, setDigestLocale] = React.useState<AppLocale>(appLocale);
  const [digest, setDigest] = React.useState<DailyDigestPayload | null>(null);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const fetchKey =
    open && workspaceId ? `${workspaceId}:${digestLocale}` : null;

  React.useEffect(() => {
    if (!fetchKey || !workspaceId) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/digest?locale=${digestLocale}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: DailyDigestPayload | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load morning digest");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setDigest(payload.data);
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading morning digest");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchKey, workspaceId, digestLocale]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  const handleCopy = async () => {
    if (!digest?.whatsappText) return;
    try {
      await navigator.clipboard.writeText(digest.whatsappText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-h-[88vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <div className="flex items-center justify-between gap-2 pe-6">
            <DialogTitle className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground">
              <Sunrise className="size-5 text-amber-pop" />
              <span>{t("dash.morningDigest")}</span>
            </DialogTitle>
            <div className="inline-flex rounded-xl border border-border bg-secondary p-0.5">
              <button
                type="button"
                onClick={() => setDigestLocale("en")}
                className={`min-h-8 cursor-pointer rounded-lg px-2.5 text-xs font-bold ${
                  digestLocale === "en"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setDigestLocale("ur")}
                className={`min-h-8 cursor-pointer rounded-lg px-2.5 text-xs font-bold ${
                  digestLocale === "ur"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
              >
                اردو
              </button>
            </div>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Daily summary of cash on hand, due schedules, approvals, low stock,
            and payables ready to share on WhatsApp.
          </DialogDescription>
        </DialogHeader>

        {errorMsg ? (
          <div
            role="alert"
            className="mt-3 rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
          >
            {errorMsg}
          </div>
        ) : loading || !digest ? (
          <div className="mt-4 space-y-3">
            <div className="h-16 animate-pulse rounded-xl bg-secondary" />
            <div className="h-44 animate-pulse rounded-xl bg-secondary" />
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-border/30 bg-mint/25 p-2.5">
                <p className="text-[10px] font-bold text-mint-strong">Cash</p>
                <p className="tabular-nums mt-0.5 font-display text-sm font-extrabold text-foreground">
                  {formatPKR(digest.cashOnHand)}
                </p>
              </div>
              <div className="rounded-xl border border-border/30 bg-secondary/50 p-2.5">
                <p className="text-[10px] font-bold text-muted-foreground">
                  Due Items
                </p>
                <p className="tabular-nums mt-0.5 font-display text-sm font-extrabold text-foreground">
                  {digest.dueSchedulesCount}
                </p>
              </div>
              <div className="rounded-xl border border-border/30 bg-amber-soft/50 p-2.5 dark:bg-amber-soft/30">
                <p className="text-[10px] font-bold text-foreground/80">
                  Pending
                </p>
                <p className="tabular-nums mt-0.5 font-display text-sm font-extrabold text-foreground">
                  {digest.pendingApprovalsCount}
                </p>
              </div>
              <div className="rounded-xl border border-border/30 bg-coral/15 p-2.5">
                <p className="text-[10px] font-bold text-coral-strong">
                  Low Stock
                </p>
                <p className="tabular-nums mt-0.5 font-display text-sm font-extrabold text-foreground">
                  {digest.lowStockCount}
                </p>
              </div>
            </div>

            <pre
              dir={digestLocale === "ur" ? "rtl" : "ltr"}
              className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-2xl border-[1.5px] border-border bg-secondary/45 p-4 font-sans text-xs leading-relaxed text-foreground"
            >
              {digest.whatsappText}
            </pre>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={buildWhatsAppUrl(null, digest.whatsappText)}
                target="_blank"
                rel="noreferrer"
                className="bento-pill bento-press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-xs font-extrabold text-[#141413]"
              >
                <MessageCircle className="size-4" />
                <span>{t("dash.sendWhatsApp")}</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-secondary px-4 text-xs font-bold text-foreground"
              >
                {copied ? (
                  <Check className="size-4 text-mint-strong" />
                ) : (
                  <Copy className="size-4" />
                )}
                <span>{copied ? t("khatta.copied") : t("dash.copyDigest")}</span>
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
