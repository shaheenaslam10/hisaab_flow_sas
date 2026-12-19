"use client";

import * as React from "react";
import {
  Check,
  Copy,
  FileText,
  Handshake,
  MessageCircle,
  Printer,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import type { PartyStatementDTO } from "@/lib/khatta-types";
import {
  formatPKR,
  formatShortDate,
  PARTY_TYPE_LABELS,
  TX_KIND_LABELS,
} from "@/lib/ledger-types";
import {
  buildWhatsAppUrl,
  formatPartyKhattaWhatsApp,
  formatSettlementSlipWhatsApp,
} from "@/lib/whatsapp-share";

type RangePreset = "ALL" | "MONTH" | "30D";

function computePresetDates(preset: RangePreset): { from: string; to: string } {
  if (preset === "ALL") return { from: "", to: "" };
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (preset === "MONTH") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    return { from: start.toISOString().slice(0, 10), to };
  }
  const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from: start.toISOString().slice(0, 10), to };
}

export function PartyKhattaSheet({
  workspaceId,
  partyId,
  onClose,
}: {
  workspaceId: string | null;
  partyId: string | null;
  onClose: () => void;
}) {
  const { openQuickAdd, dataRevision } = useWorkspace();
  const { t } = useLanguage();
  const [preset, setPreset] = React.useState<RangePreset>("ALL");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [statement, setStatement] = React.useState<PartyStatementDTO | null>(
    null
  );
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const fetchKey =
    workspaceId && partyId
      ? `${workspaceId}:${partyId}:${fromDate}:${toDate}:${dataRevision}`
      : null;

  React.useEffect(() => {
    if (!workspaceId || !partyId || !fetchKey) return;
    let cancelled = false;

    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const qs = params.toString();

    fetch(
      `/api/v1/workspaces/${workspaceId}/parties/${partyId}/statement${qs ? `?${qs}` : ""}`,
      {
        credentials: "include",
        cache: "no-store",
      }
    )
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: PartyStatementDTO | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load khatta statement");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setStatement(payload.data);
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading khatta statement");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, partyId, fromDate, toDate, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  const applyPreset = (next: RangePreset) => {
    setPreset(next);
    const dates = computePresetDates(next);
    setFromDate(dates.from);
    setToDate(dates.to);
  };

  const whatsappText = React.useMemo(() => {
    if (!statement) return "";
    return formatPartyKhattaWhatsApp({
      workspaceName: statement.workspaceName,
      partyName: statement.party.name,
      from: statement.from,
      to: statement.to,
      closingBalance: statement.closingBalance,
      entries: statement.entries,
    });
  }, [statement]);

  const whatsappHref = React.useMemo(() => {
    if (!statement) return "#";
    return buildWhatsAppUrl(statement.party.phone, whatsappText);
  }, [statement, whatsappText]);

  const handleCopy = async () => {
    if (!whatsappText) return;
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSettle = () => {
    if (!statement) return;
    const closingNum = Number(statement.closingBalance) || 0;
    onClose();
    openQuickAdd({
      action: "settle-due",
      partyId: statement.party.id,
      amount: Math.abs(closingNum) > 0 ? Math.abs(closingNum).toFixed(2) : "",
      title: `Settle with ${statement.party.name}`,
      settleDirection: closingNum >= 0 ? "receive" : "pay",
    });
  };

  const closingNum = Number(statement?.closingBalance ?? "0");

  return (
    <Sheet
      open={Boolean(partyId)}
      onOpenChange={(open) => {
        if (!open) {
          setStatement(null);
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl overflow-y-auto border-s-[1.5px] border-border bg-card p-0"
      >
        {loading || !statement ? (
          <div className="space-y-4 p-6">
            <div className="h-8 w-52 animate-pulse rounded-xl bg-secondary" />
            <div className="h-24 animate-pulse rounded-2xl bg-secondary" />
            <div className="h-44 animate-pulse rounded-2xl bg-secondary" />
          </div>
        ) : (
          <>
            <SheetHeader className="border-b-[1.5px] border-border/15 bg-secondary/40 px-5 pt-5 pb-4 text-start">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border bg-mint px-2.5 py-0.5 text-[11px] font-extrabold text-[#141413]">
                  Khatta Statement
                </span>
                <span className="rounded-full border border-border/40 bg-card px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                  {PARTY_TYPE_LABELS[statement.party.type]}
                </span>
              </div>
              <SheetTitle className="mt-1 font-display text-xl font-extrabold text-foreground">
                {statement.party.name}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                {statement.workspaceName}
                {statement.party.phone ? ` · ${statement.party.phone}` : ""}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4 p-5">
              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
                >
                  {errorMsg}
                </div>
              ) : null}

              {/* Action Buttons (WhatsApp, Copy, Print PDF, Settle) */}
              <div className="print-hide flex flex-wrap gap-2">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="bento-pill bento-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-mint px-3.5 text-xs font-extrabold text-[#141413]"
                >
                  <MessageCircle className="size-4" />
                  <span>{t("khatta.shareWhatsApp")}</span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-secondary px-3 text-xs font-bold text-foreground"
                >
                  {copied ? (
                    <Check className="size-4 text-mint-strong" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  <span>{copied ? t("khatta.copied") : t("khatta.copy")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3 text-xs font-bold text-foreground"
                >
                  <Printer className="size-4" />
                  <span>{t("khatta.printPdf")}</span>
                </button>

                {Math.abs(closingNum) > 0.005 ? (
                  <button
                    type="button"
                    onClick={handleSettle}
                    className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-3.5 text-xs font-bold text-white"
                  >
                    <Handshake className="size-4" />
                    <span>Settle</span>
                  </button>
                ) : null}
              </div>

              {/* Date Range Selector */}
              <div className="print-hide flex flex-wrap items-center gap-2 rounded-2xl border border-border/25 bg-secondary/40 p-3">
                {(
                  [
                    { id: "ALL", label: "All Time" },
                    { id: "MONTH", label: "This Month" },
                    { id: "30D", label: "30 Days" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applyPreset(item.id)}
                    className={`min-h-9 cursor-pointer rounded-lg border px-2.5 text-xs font-bold ${
                      preset === item.id
                        ? "border-border bg-mint text-[#141413]"
                        : "border-border/30 bg-card text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <input
                  id="khatta-from"
                  type="date"
                  aria-label="From date"
                  value={fromDate}
                  onChange={(e) => {
                    setPreset("ALL");
                    setFromDate(e.target.value);
                  }}
                  className="min-h-9 rounded-lg border border-border/40 bg-card px-2 text-xs text-foreground"
                />
                <input
                  id="khatta-to"
                  type="date"
                  aria-label="To date"
                  value={toDate}
                  onChange={(e) => {
                    setPreset("ALL");
                    setToDate(e.target.value);
                  }}
                  className="min-h-9 rounded-lg border border-border/40 bg-card px-2 text-xs text-foreground"
                />
              </div>

              {/* Balance KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="min-w-0 rounded-xl border border-border/30 bg-secondary/50 p-3">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    Opening
                  </p>
                  <p className="tabular-nums mt-0.5 break-words font-display text-sm font-extrabold text-foreground">
                    {formatPKR(statement.openingBalanceBeforeRange)}
                  </p>
                </div>
                <div className="min-w-0 rounded-xl border border-border/30 bg-mint/20 p-3">
                  <p className="text-[11px] font-semibold text-mint-strong">
                    Debits (+)
                  </p>
                  <p className="tabular-nums mt-0.5 break-words font-display text-sm font-extrabold text-foreground">
                    {formatPKR(statement.totalDebits)}
                  </p>
                </div>
                <div className="min-w-0 rounded-xl border border-border/30 bg-coral/15 p-3">
                  <p className="text-[11px] font-semibold text-coral-strong dark:text-coral">
                    Credits (-)
                  </p>
                  <p className="tabular-nums mt-0.5 break-words font-display text-sm font-extrabold text-foreground">
                    {formatPKR(statement.totalCredits)}
                  </p>
                </div>
                <div
                  className={`min-w-0 rounded-xl border-[1.5px] border-border p-3 ${
                    closingNum > 0
                      ? "bg-mint text-[#141413]"
                      : closingNum < 0
                        ? "bg-coral text-white"
                        : "bg-secondary text-foreground"
                  }`}
                >
                  <p className="text-[11px] font-bold opacity-90">
                    {closingNum > 0
                      ? "To Receive"
                      : closingNum < 0
                        ? "To Pay"
                        : "Settled"}
                  </p>
                  <p className="tabular-nums mt-0.5 break-words font-display text-sm font-extrabold">
                    {formatPKR(Math.abs(closingNum))}
                  </p>
                </div>
              </div>

              {/* Chronological Running Statement */}
              <section className="overflow-hidden rounded-2xl border-[1.5px] border-border">
                <div className="flex items-center justify-between border-b border-border/15 bg-secondary/50 px-4 py-2.5">
                  <h3 className="flex items-center gap-1.5 font-display text-xs font-extrabold text-foreground">
                    <FileText className="size-3.5 text-cobalt" />
                    <span>Running Ledger ({statement.entries.length})</span>
                  </h3>
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    Posted only
                  </span>
                </div>

                {statement.entries.length === 0 ? (
                  <p className="p-6 text-center text-xs text-muted-foreground">
                    No posted entries in this date range.
                  </p>
                ) : (
                  <div className="divide-y divide-border/15">
                    {statement.entries.map((entry) => {
                      const deb = Number(entry.debit) || 0;
                      const cred = Number(entry.credit) || 0;
                      const run = Number(entry.runningBalance) || 0;
                      return (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-foreground">
                                {entry.title}
                              </span>
                              {entry.unitCode ? (
                                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-extrabold text-foreground">
                                  {entry.unitCode}
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {formatShortDate(entry.occurredAt)} ·{" "}
                              {TX_KIND_LABELS[entry.kind]}
                              {entry.lineNote ? ` · ${entry.lineNote}` : ""}
                            </p>
                          </div>

                          <div className="shrink-0 text-end">
                            <p
                              className={`tabular-nums font-display font-extrabold ${
                                deb > 0
                                  ? "text-mint-strong"
                                  : "text-coral-strong dark:text-coral"
                              }`}
                            >
                              {deb > 0
                                ? `+${formatPKR(deb)}`
                                : `-${formatPKR(cred)}`}
                            </p>
                            <p className="tabular-nums mt-0.5 text-[11px] font-semibold text-muted-foreground">
                              Bal: {run >= 0 ? "" : "-"}
                              {formatPKR(Math.abs(run))}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recent Settlements with 1-Tap Slip Share */}
              {statement.recentSettlements.length > 0 ? (
                <section className="space-y-2">
                  <h3 className="font-display text-xs font-extrabold text-foreground">
                    Recent Settlements ({statement.recentSettlements.length})
                  </h3>
                  {statement.recentSettlements.map((stl) => {
                    const slipText = formatSettlementSlipWhatsApp({
                      workspaceName: statement.workspaceName,
                      partyName: statement.party.name,
                      agreementTitle: stl.agreementTitle,
                      approvedLogsTotal: stl.approvedLogsTotal,
                      kharchaDeducted: stl.kharchaDeducted,
                      netPaidAmount: stl.netPaidAmount,
                      direction: stl.direction,
                      settledAt: stl.settledAt,
                      notes: stl.notes,
                    });
                    return (
                      <div
                        key={stl.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/30 bg-secondary/40 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-foreground">
                            {stl.agreementTitle} · {formatShortDate(stl.settledAt)}
                          </p>
                          <p className="tabular-nums text-[11px] text-muted-foreground">
                            Work {formatPKR(stl.approvedLogsTotal)} − Kharcha{" "}
                            {formatPKR(stl.kharchaDeducted)} ={" "}
                            <strong className="text-foreground">
                              {formatPKR(stl.netPaidAmount)}
                            </strong>
                          </p>
                        </div>

                        <a
                          href={buildWhatsAppUrl(statement.party.phone, slipText)}
                          target="_blank"
                          rel="noreferrer"
                          className="print-hide inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-border bg-mint px-2.5 text-[11px] font-extrabold text-[#141413]"
                        >
                          <MessageCircle className="size-3.5" />
                          <span>Slip</span>
                        </a>
                      </div>
                    );
                  })}
                </section>
              ) : null}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
