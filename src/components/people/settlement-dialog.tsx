"use client";

import * as React from "react";
import {
  Check,
  Copy,
  Handshake,
  MessageCircle,
  Split,
  Trash2,
} from "lucide-react";
import type { SettlementDirection } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  formatPKR,
  formatShortDate,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { SettlementPreviewData } from "@/lib/agreement-types";
import {
  buildWhatsAppUrl,
  formatSettlementSlipWhatsApp,
} from "@/lib/whatsapp-share";

interface SplitRow {
  rowId: string;
  walletId: string;
  amount: string;
}

export function SettlementDialog({
  agreementId,
  workspaceId,
  wallets,
  onClose,
  onSettled,
}: {
  agreementId: string | null;
  workspaceId: string;
  wallets: WalletBalanceItem[];
  onClose: () => void;
  onSettled: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const { locale, t } = useLanguage();
  const [preview, setPreview] = React.useState<SettlementPreviewData | null>(
    null
  );
  const [settledSlip, setSettledSlip] = React.useState<{
    partyName: string;
    partyPhone: string | null;
    agreementTitle: string;
    approvedLogsTotal: string;
    kharchaDeducted: string;
    netPaidAmount: string;
    rentComponent: string | null;
    extraFixedComponent: string | null;
    profitSharePct: string | null;
    direction: SettlementDirection;
    settledAt: string;
    notes: string | null;
  } | null>(null);
  const [copiedSlip, setCopiedSlip] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [direction, setDirection] = React.useState<SettlementDirection>(
    "WORKSPACE_PAID_PARTY"
  );
  const [netPaidAmount, setNetPaidAmount] = React.useState("");
  const [splitWallets, setSplitWallets] = React.useState(false);
  const [singleWalletId, setSingleWalletId] = React.useState("");
  const [splits, setSplits] = React.useState<SplitRow[]>([
    { rowId: "st-1", walletId: "", amount: "" },
    { rowId: "st-2", walletId: "", amount: "" },
  ]);
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const defaultWalletId =
    wallets.find((w) => !w.isExternalCustodian)?.id ?? wallets[0]?.id ?? "";

  const fetchKey = agreementId ? `${workspaceId}:${agreementId}` : null;

  React.useEffect(() => {
    if (!agreementId || !fetchKey) return;
    let cancelled = false;

    fetch(
      `/api/v1/workspaces/${workspaceId}/agreements/${agreementId}/settlement-preview`,
      {
        credentials: "include",
        cache: "no-store",
      }
    )
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: SettlementPreviewData | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load settlement preview");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setPreview(payload.data);
        setDirection(payload.data.recommendedDirection);
        setNetPaidAmount(payload.data.recommendedNetAmount);
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading settlement preview");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, agreementId, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  const handleSettle = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!agreementId) return;

    const netNum = Number(netPaidAmount) || 0;
    if (netNum < 0) {
      setErrorMsg("Settlement amount cannot be negative");
      return;
    }

    const walletSplits: Array<{ walletId: string; amount: string }> = [];
    if (netNum > 0) {
      if (splitWallets) {
        for (const r of splits) {
          const amt = Number(r.amount) || 0;
          const wId = r.walletId || defaultWalletId;
          if (amt > 0 && wId) {
            walletSplits.push({ walletId: wId, amount: amt.toFixed(2) });
          }
        }
      } else {
        const wId = singleWalletId || defaultWalletId;
        if (!wId) {
          setErrorMsg("Select a wallet to settle from/into");
          return;
        }
        walletSplits.push({ walletId: wId, amount: netNum.toFixed(2) });
      }
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/agreements/${agreementId}/settle`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            direction,
            netPaidAmount: netNum.toFixed(2),
            notes: notes.trim() || null,
            walletSplits,
          }),
        }
      );
      const payload = (await res.json()) as {
        data: {
          approvedLogsTotal: string;
          kharchaDeducted: string;
          netPaidAmount: string;
          direction: SettlementDirection;
          settledAt: string;
        } | null;
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Settlement failed");
        return;
      }
      onSettled();
      if (preview && payload.data) {
        setSettledSlip({
          partyName: preview.agreement.partyName,
          partyPhone: preview.agreement.partyPhone,
          agreementTitle: preview.agreement.title,
          approvedLogsTotal: payload.data.approvedLogsTotal,
          kharchaDeducted: payload.data.kharchaDeducted,
          netPaidAmount: payload.data.netPaidAmount,
          rentComponent: preview.agreement.rentComponent ?? null,
          extraFixedComponent: preview.agreement.extraFixedComponent ?? null,
          profitSharePct: preview.agreement.profitSharePct ?? null,
          direction: payload.data.direction,
          settledAt: payload.data.settledAt,
          notes: notes.trim() || null,
        });
      } else {
        onClose();
      }
    } catch {
      setErrorMsg("Network error executing settlement");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(agreementId)}
      onOpenChange={(open) => {
        if (!open) {
          setPreview(null);
          setSettledSlip(null);
          onClose();
        }
      }}
    >
      <DialogContent className="bento-card max-h-[90vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {t("settle.title")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {preview
              ? `${preview.agreement.partyName} — ${preview.agreement.title}`
              : t("settle.calculating")}
          </DialogDescription>
        </DialogHeader>

        {settledSlip ? (
          <div className="mt-3 space-y-4">
            <div className="rounded-2xl border-[1.5px] border-border bg-mint p-4 text-[#141413]">
              <div className="flex items-center gap-2 font-display text-base font-extrabold">
                <Check className="size-5" />
                <span>{t("settle.recorded")}</span>
              </div>
              <p className="mt-1 text-xs font-semibold">
                {settledSlip.partyName} — {settledSlip.agreementTitle}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-white/75 p-2">
                  <span className="block text-[10px] font-semibold opacity-75">
                    {t("settle.workShare")}
                  </span>
                  <strong dir="ltr" className="tabular-nums font-display">
                    {formatPKR(settledSlip.approvedLogsTotal)}
                  </strong>
                </div>
                <div className="rounded-xl bg-white/75 p-2">
                  <span className="block text-[10px] font-semibold opacity-75">
                    {t("settle.kharcha")}
                  </span>
                  <strong dir="ltr" className="tabular-nums font-display">
                    {formatPKR(settledSlip.kharchaDeducted)}
                  </strong>
                </div>
                <div className="rounded-xl bg-white p-2">
                  <span className="block text-[10px] font-semibold opacity-75">
                    {t("settle.netSettled")}
                  </span>
                  <strong dir="ltr" className="tabular-nums font-display">
                    {formatPKR(settledSlip.netPaidAmount)}
                  </strong>
                </div>
              </div>
            </div>

            {(() => {
              const slipText = formatSettlementSlipWhatsApp({
                workspaceName: activeWorkspace?.name ?? "HisaabFlow",
                partyName: settledSlip.partyName,
                agreementTitle: settledSlip.agreementTitle,
                approvedLogsTotal: settledSlip.approvedLogsTotal,
                kharchaDeducted: settledSlip.kharchaDeducted,
                netPaidAmount: settledSlip.netPaidAmount,
                rentComponent: settledSlip.rentComponent,
                extraFixedComponent: settledSlip.extraFixedComponent,
                profitSharePct: settledSlip.profitSharePct,
                locale,
                direction: settledSlip.direction,
                settledAt: settledSlip.settledAt,
                notes: settledSlip.notes,
              });
              return (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={buildWhatsAppUrl(settledSlip.partyPhone, slipText)}
                    target="_blank"
                    rel="noreferrer"
                    className="bento-pill bento-press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-xs font-extrabold text-[#141413]"
                  >
                    <MessageCircle className="size-4" />
                    <span>{t("settle.shareSlipWhatsApp")}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(slipText).then(() => {
                        setCopiedSlip(true);
                        window.setTimeout(() => setCopiedSlip(false), 2000);
                      });
                    }}
                    className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-secondary px-3.5 text-xs font-bold text-foreground"
                  >
                    {copiedSlip ? (
                      <Check className="size-4 text-mint-strong" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                    <span>
                      {copiedSlip ? t("khatta.copied") : t("khatta.copy")}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettledSlip(null);
                      setPreview(null);
                      onClose();
                    }}
                    className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
                  >
                    {t("common.done")}
                  </button>
                </div>
              );
            })()}
          </div>
        ) : loading || !preview ? (
          <div className="space-y-3 py-4">
            <div className="h-20 animate-pulse rounded-xl bg-secondary" />
            <div className="h-28 animate-pulse rounded-xl bg-secondary" />
          </div>
        ) : (
          <form onSubmit={handleSettle} className="mt-2 space-y-4">
            {/* Crystal-Clear Breakdown */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border-[1.5px] border-border/30 bg-secondary/50 p-3">
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {t("settle.approvedLogs")}
                </p>
                <p
                  dir="ltr"
                  className="tabular-nums mt-0.5 text-start font-display text-base font-extrabold text-foreground"
                >
                  {formatPKR(preview.approvedLogsTotal)}
                </p>
              </div>
              <div className="rounded-xl border-[1.5px] border-border/30 bg-amber-soft/50 p-3 dark:bg-amber-soft/30">
                <p className="text-[11px] font-semibold text-foreground/80">
                  {t("contrib.kharchaTaken")}
                </p>
                <p
                  dir="ltr"
                  className="tabular-nums mt-0.5 text-start font-display text-base font-extrabold text-foreground"
                >
                  {formatPKR(preview.kharchaGivenInPeriod)}
                </p>
              </div>
              <div
                className={`rounded-xl border-[1.5px] border-border p-3 ${
                  direction === "WORKSPACE_PAID_PARTY"
                    ? "bg-coral text-white"
                    : "bg-mint text-[#141413]"
                }`}
              >
                <p className="text-[11px] font-bold opacity-90">
                  {direction === "WORKSPACE_PAID_PARTY"
                    ? t("settle.netToPay")
                    : t("settle.netToCollect")}
                </p>
                <p
                  dir="ltr"
                  className="tabular-nums mt-0.5 text-start font-display text-base font-extrabold"
                >
                  {formatPKR(preview.recommendedNetAmount)}
                </p>
              </div>
            </div>

            {/* Itemized Hybrid Partnership Breakdown (Rent + Extra Fixed + Profit Share) */}
            {preview.agreement.rentComponent ||
            preview.agreement.extraFixedComponent ? (() => {
              const rentNum = Number(preview.agreement.rentComponent ?? "0") || 0;
              const extraNum =
                Number(preview.agreement.extraFixedComponent ?? "0") || 0;
              const approvedNum = Number(preview.approvedLogsTotal) || 0;
              const profitPortion = Math.max(
                0,
                Math.round((approvedNum - (rentNum + extraNum)) * 100) / 100
              );
              return (
                <div className="rounded-2xl border-[1.5px] border-border/30 bg-mint/20 p-3 text-xs space-y-1">
                  <p className="font-display text-xs font-extrabold text-foreground">
                    {t("settle.hybridBreakdown")}
                  </p>
                  {rentNum > 0 ? (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        {t("settle.shopRentLine")}
                      </span>
                      <span dir="ltr" className="tabular-nums font-bold text-foreground">
                        {formatPKR(rentNum)}
                      </span>
                    </div>
                  ) : null}
                  {extraNum > 0 ? (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        {t("settle.extraFixedLine")}
                      </span>
                      <span dir="ltr" className="tabular-nums font-bold text-foreground">
                        {formatPKR(extraNum)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between border-t border-border/15 pt-1">
                    <span className="text-muted-foreground">
                      {t("settle.profitShareLine")}
                      {preview.agreement.profitSharePct
                        ? ` (${Number(preview.agreement.profitSharePct)}%)`
                        : ""}
                    </span>
                    <span dir="ltr" className="tabular-nums font-bold text-foreground">
                      {formatPKR(profitPortion)}
                    </span>
                  </div>
                </div>
              );
            })() : null}

            {/* Itemized Approved Unsettled Logs */}
            {preview.unsettledLogs.length > 0 ? (
              <div className="rounded-2xl border-[1.5px] border-border/25 bg-secondary/40 p-3">
                <p className="mb-2 text-xs font-extrabold text-foreground">
                  {t("settle.includedApproved")} ({preview.unsettledLogs.length})
                </p>
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {preview.unsettledLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-semibold text-foreground">
                        {log.title} ({formatShortDate(log.occurredAt)})
                      </span>
                      <span
                        dir="ltr"
                        className="tabular-nums shrink-0 font-display font-bold text-foreground"
                      >
                        {formatPKR(log.payableAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-border/25 bg-secondary/40 p-3 text-xs text-muted-foreground">
                {t("settle.noNewApproved")} (
                <span dir="ltr">{formatPKR(preview.livePartyBalance)}</span>).
              </p>
            )}

            {/* Direction & Net Amount */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection("WORKSPACE_PAID_PARTY")}
                className={`min-h-10 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                  direction === "WORKSPACE_PAID_PARTY"
                    ? "border-border bg-coral text-white"
                    : "border-border/30 bg-secondary text-foreground"
                }`}
              >
                {t("settle.shopPaysParty")}
              </button>
              <button
                type="button"
                onClick={() => setDirection("PARTY_PAID_WORKSPACE")}
                className={`min-h-10 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                  direction === "PARTY_PAID_WORKSPACE"
                    ? "border-border bg-mint text-[#141413]"
                    : "border-border/30 bg-secondary text-foreground"
                }`}
              >
                {t("settle.partyPaysShop")}
              </button>
            </div>

            <div>
              <label
                htmlFor="settle-amount"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("settle.netCashLabel")}
              </label>
              <input
                id="settle-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={netPaidAmount}
                onChange={(e) => setNetPaidAmount(e.target.value)}
                className="tabular-nums min-h-12 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 font-display text-lg font-extrabold text-foreground"
                required
              />
            </div>

            {/* Single or Split Wallet Selector */}
            {Number(netPaidAmount) > 0 && wallets.length > 0 ? (
              <div className="space-y-2.5 rounded-2xl border-[1.5px] border-border/30 bg-secondary/45 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-foreground">
                    {direction === "WORKSPACE_PAID_PARTY"
                      ? t("settle.payFromWallets")
                      : t("settle.receiveIntoWallets")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSplitWallets((s) => !s)}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-bold ${
                      splitWallets
                        ? "bg-cobalt text-white"
                        : "bg-card text-foreground"
                    }`}
                  >
                    <Split className="size-3.5" />
                    <span>
                      {splitWallets
                        ? t("units.singleWallet")
                        : t("units.splitWallets")}
                    </span>
                  </button>
                </div>

                {!splitWallets ? (
                  <select
                    aria-label="Settlement wallet"
                    value={singleWalletId || defaultWalletId}
                    onChange={(e) => setSingleWalletId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatPKR(w.currentBalance)})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="space-y-2">
                    {splits.map((row) => (
                      <div
                        key={row.rowId}
                        className="grid grid-cols-12 items-center gap-2"
                      >
                        <select
                          aria-label="Split wallet"
                          value={row.walletId || defaultWalletId}
                          onChange={(e) =>
                            setSplits((prev) =>
                              prev.map((r) =>
                                r.rowId === row.rowId
                                  ? { ...r, walletId: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="col-span-6 min-h-10 rounded-xl border-[1.5px] border-border bg-card px-2 text-xs font-semibold text-foreground"
                        >
                          {wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          placeholder={t("common.amountPlaceholder")}
                          value={row.amount}
                          onChange={(e) =>
                            setSplits((prev) =>
                              prev.map((r) =>
                                r.rowId === row.rowId
                                  ? { ...r, amount: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="tabular-nums col-span-4 min-h-10 rounded-xl border-[1.5px] border-border bg-card px-2 text-xs font-bold text-foreground"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSplits((prev) =>
                              prev.length > 1
                                ? prev.filter((r) => r.rowId !== row.rowId)
                                : prev
                            )
                          }
                          aria-label="Remove split row"
                          className="col-span-2 flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-border/30 bg-card text-muted-foreground"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setSplits((prev) => [
                          ...prev,
                          {
                            rowId: `st-${Date.now()}`,
                            walletId: defaultWalletId,
                            amount: "",
                          },
                        ])
                      }
                      className="cursor-pointer text-xs font-bold underline"
                    >
                      + {t("qa.addWalletLine")}
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            <input
              type="text"
              placeholder={t("settle.notePlaceholder")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
            />

            {errorMsg ? (
              <p className="text-sm font-semibold text-coral-strong" role="alert">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
              >
                {submitting ? (
                  <span>{t("settle.settling")}</span>
                ) : (
                  <>
                    <Handshake className="size-4" />
                    <span>{t("settle.markSettled")}</span>
                    <Check className="size-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
