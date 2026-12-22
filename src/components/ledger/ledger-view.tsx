"use client";

import * as React from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Plus,
  RotateCcw,
  Search,
  Split,
} from "lucide-react";
import type { TransactionKind } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getTxKindLabel, type I18nKey } from "@/lib/i18n";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";
import type { WorkspaceReportSummaryDTO } from "@/lib/khatta-types";
import {
  formatPKR,
  formatShortDate,
  type PartyBalanceItem,
  type TransactionItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";

type DatePresetId = "ALL" | "TODAY" | "7D" | "MONTH" | "CUSTOM";

function dateRangeForPreset(preset: DatePresetId): { from: string; to: string } {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  if (preset === "TODAY") return { from: today, to: today };
  if (preset === "7D") {
    const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    return { from: start.toISOString().slice(0, 10), to: today };
  }
  if (preset === "MONTH") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    return { from: start.toISOString().slice(0, 10), to: today };
  }
  return { from: "", to: "" };
}

type FilterChipId =
  | "ALL"
  | "INCOME"
  | "EXPENSE"
  | "TRANSFER"
  | "ADVANCE_KHARCHA"
  | "SETTLEMENT"
  | "PENDING";

const FILTER_CHIPS: Array<{ id: FilterChipId; labelKey: I18nKey }> = [
  { id: "ALL", labelKey: "ledger.chipAll" },
  { id: "INCOME", labelKey: "ledger.chipIncome" },
  { id: "EXPENSE", labelKey: "ledger.chipExpense" },
  { id: "TRANSFER", labelKey: "ledger.chipTransfer" },
  { id: "ADVANCE_KHARCHA", labelKey: "ledger.chipKharcha" },
  { id: "SETTLEMENT", labelKey: "ledger.chipSettlement" },
  { id: "PENDING", labelKey: "ledger.chipPending" },
];

export function LedgerView() {
  const { activeWorkspace, openQuickAdd, dataRevision, bumpDataRevision } =
    useWorkspace();
  const { locale, t } = useLanguage();

  const [activeChip, setActiveChip] = React.useState<FilterChipId>("ALL");
  const [datePreset, setDatePreset] = React.useState<DatePresetId>("ALL");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [walletFilter, setWalletFilter] = React.useState("");
  const [partyFilter, setPartyFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [wallets, setWallets] = React.useState<WalletBalanceItem[]>([]);
  const [parties, setParties] = React.useState<PartyBalanceItem[]>([]);
  const [transactions, setTransactions] = React.useState<TransactionItem[]>([]);
  const [report, setReport] = React.useState<WorkspaceReportSummaryDTO | null>(
    null
  );
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState(0);
  const [canApprove, setCanApprove] = React.useState(false);
  const [canVoid, setCanVoid] = React.useState(false);
  const [loadedQueryKey, setLoadedQueryKey] = React.useState<string | null>(
    null
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>(
    {}
  );
  const [approvingId, setApprovingId] = React.useState<string | null>(null);
  const [voidTarget, setVoidTarget] = React.useState<TransactionItem | null>(
    null
  );
  const [voidReason, setVoidReason] = React.useState("");
  const [voiding, setVoiding] = React.useState(false);

  const workspaceId = activeWorkspace?.id ?? null;

  // Load filter dropdown options per workspace
  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/v1/workspaces/${workspaceId}/wallets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/parties`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([wRes, pRes]) => {
        if (cancelled) return;
        setWallets((wRes.data ?? []) as WalletBalanceItem[]);
        setParties((pRes.data ?? []) as PartyBalanceItem[]);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [workspaceId, dataRevision]);

  const filterParamsString = React.useMemo(() => {
    const params = new URLSearchParams();
    if (activeChip === "PENDING") {
      params.set("status", "PENDING");
    } else if (activeChip !== "ALL") {
      params.set("kind", activeChip as TransactionKind);
    }
    if (walletFilter) params.set("walletId", walletFilter);
    if (partyFilter) params.set("partyId", partyFilter);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    return params.toString();
  }, [activeChip, walletFilter, partyFilter, searchQuery, fromDate, toDate]);

  const queryString = React.useMemo(() => {
    const params = new URLSearchParams(filterParamsString);
    params.set("page", String(page));
    params.set("limit", "20");
    return params.toString();
  }, [filterParamsString, page]);

  // Fetch Monthly P&L & Category Analytics report for the active date range
  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const qs = params.toString();

    fetch(
      `/api/v1/workspaces/${workspaceId}/reports/summary${qs ? `?${qs}` : ""}`,
      { credentials: "include", cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((payload: { data?: WorkspaceReportSummaryDTO | null }) => {
        if (!cancelled) setReport(payload.data ?? null);
      })
      .catch(() => {
        if (!cancelled) setReport(null);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, fromDate, toDate, dataRevision]);

  const queryKey = workspaceId
    ? `${workspaceId}:${queryString}:${dataRevision}`
    : null;

  React.useEffect(() => {
    if (!workspaceId || !queryKey) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/transactions?${queryString}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: TransactionItem[] | null;
          error: { message: string } | null;
          meta?: {
            total?: number;
            totalPages?: number;
            canApprove?: boolean;
            canVoid?: boolean;
          };
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load ledger");
          setLoadedQueryKey(queryKey);
          return;
        }
        setErrorMsg(null);
        setTransactions(payload.data);
        setTotalCount(payload.meta?.total ?? payload.data.length);
        setTotalPages(payload.meta?.totalPages ?? 1);
        setCanApprove(Boolean(payload.meta?.canApprove));
        setCanVoid(Boolean(payload.meta?.canVoid));
        setLoadedQueryKey(queryKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading ledger");
        setLoadedQueryKey(queryKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, queryString, queryKey]);

  const loading = Boolean(queryKey) && loadedQueryKey !== queryKey;

  if (!activeWorkspace) {
    return (
      <section className="bento-card p-6 text-center">
        <p className="font-display text-lg font-bold text-foreground">
          Select a workspace to view its ledger.
        </p>
      </section>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleApprove = async (txId: string) => {
    setApprovingId(txId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/transactions/${txId}/approve`,
        {
          method: "POST",
          credentials: "include",
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not approve transaction");
        return;
      }
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error approving transaction");
    } finally {
      setApprovingId(null);
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    setVoiding(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/transactions/${voidTarget.id}/void`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: voidReason.trim() || undefined,
          }),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not void transaction");
        return;
      }
      setVoidTarget(null);
      setVoidReason("");
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error voiding transaction");
    } finally {
      setVoiding(false);
    }
  };

  const profile = getWorkspaceUiProfile(activeWorkspace);
  const visibleFilterChips = FILTER_CHIPS.filter(
    (chip) => !(profile.hideGiveKharcha && chip.id === "ADVANCE_KHARCHA")
  );

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("ledger.title")}
          </h1>
          <p className="tabular-nums mt-1 text-sm text-muted-foreground">
            {activeWorkspace.name} — {totalCount} {t("ledger.entriesRecorded")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <a
            href={`/api/v1/workspaces/${activeWorkspace.id}/reports/export.csv${filterParamsString ? `?${filterParamsString}` : ""}`}
            download
            className="bento-pill bento-press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-card px-3.5 font-display text-xs font-bold text-foreground hover:bg-secondary"
          >
            <Download className="size-4 text-cobalt" />
            <span>{t("ledger.exportCsv")}</span>
          </a>

          <button
            type="button"
            onClick={() => openQuickAdd()}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 font-display text-sm font-bold text-white hover:bg-cobalt/90"
          >
            <Plus className="size-4" />
            <span>{t("ledger.newEntry")}</span>
          </button>
        </div>
      </section>

      {/* Date Range Presets + Monthly P&L & Category Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "ALL", labelKey: "ledger.presetAll" as const },
              { id: "TODAY", labelKey: "ledger.presetToday" as const },
              { id: "7D", labelKey: "ledger.preset7d" as const },
              { id: "MONTH", labelKey: "ledger.presetMonth" as const },
              { id: "CUSTOM", labelKey: "ledger.presetCustom" as const },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setDatePreset(preset.id);
                if (preset.id !== "CUSTOM") {
                  const range = dateRangeForPreset(preset.id);
                  setFromDate(range.from);
                  setToDate(range.to);
                }
                setPage(1);
              }}
              className={`bento-press min-h-10 cursor-pointer rounded-xl border-[1.5px] px-3 text-xs font-bold ${
                datePreset === preset.id
                  ? "bento-pill border-border bg-cobalt text-white"
                  : "border-border/30 bg-card text-foreground hover:bg-secondary"
              }`}
            >
              {t(preset.labelKey)}
            </button>
          ))}

          {datePreset === "CUSTOM" ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="ledger-from"
                type="date"
                aria-label="Start date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="min-h-10 rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-semibold text-foreground"
              />
              <input
                id="ledger-to"
                type="date"
                aria-label="End date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="min-h-10 rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-semibold text-foreground"
              />
            </div>
          ) : null}
        </div>

        {report ? (
          <div className="bento-card space-y-4 p-4">
            <div
              className={`grid grid-cols-2 gap-3 ${
                profile.modules.units || !profile.hideGiveKharcha
                  ? "lg:grid-cols-4"
                  : "lg:grid-cols-3"
              }`}
            >
              <div className="min-w-0 rounded-xl border border-border/30 bg-mint/25 p-3">
                <p className="text-[11px] font-bold text-mint-strong">
                  {t("ledger.totalIncome")}
                </p>
                <p
                  dir="ltr"
                  className="tabular-nums mt-0.5 break-words font-display text-lg font-extrabold text-foreground"
                >
                  {formatPKR(report.totalIncome)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-border/30 bg-coral/15 p-3">
                <p className="text-[11px] font-bold text-coral-strong dark:text-coral">
                  {profile.hideGiveKharcha
                    ? t("ledger.totalExpenses")
                    : t("ledger.expensesKharcha")}
                </p>
                <p
                  dir="ltr"
                  className="tabular-nums mt-0.5 break-words font-display text-lg font-extrabold text-foreground"
                >
                  {formatPKR(
                    Number(report.totalExpense) + Number(report.totalKharcha)
                  )}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border-[1.5px] border-border bg-secondary/60 p-3">
                <p className="text-[11px] font-bold text-muted-foreground">
                  {t("ledger.netCashflow")}
                </p>
                <p
                  dir="ltr"
                  className={`tabular-nums mt-0.5 break-words font-display text-lg font-extrabold ${
                    Number(report.netCashflow) >= 0
                      ? "text-mint-strong"
                      : "text-coral-strong dark:text-coral"
                  }`}
                >
                  {Number(report.netCashflow) >= 0 ? "+" : "-"}
                  {formatPKR(Math.abs(Number(report.netCashflow)))}
                </p>
              </div>
              {profile.modules.units &&
              report.canViewProfit &&
              report.unitsNetProfit !== null ? (
                <div className="min-w-0 rounded-xl border-[1.5px] border-border bg-mint p-3 text-[#141413]">
                  <p className="text-[11px] font-extrabold">
                    {t("ledger.soldUnitsProfit")} ({report.unitsSoldCount})
                  </p>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-0.5 break-words font-display text-lg font-extrabold"
                  >
                    {formatPKR(report.unitsNetProfit)}
                  </p>
                </div>
              ) : !profile.hideGiveKharcha ? (
                <div className="min-w-0 rounded-xl border border-border/30 bg-secondary/40 p-3">
                  <p className="text-[11px] font-bold text-muted-foreground">
                    {t("ledger.workerKharcha")}
                  </p>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-0.5 break-words font-display text-lg font-extrabold text-foreground"
                  >
                    {formatPKR(report.totalKharcha)}
                  </p>
                </div>
              ) : null}
            </div>

            {report.categoryBreakdown.length > 0 ? (
              <div className="space-y-2 border-t border-border/15 pt-3">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                  <BarChart3 className="size-3.5 text-cobalt" />
                  <span>{t("ledger.topCategories")}</span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {report.categoryBreakdown.slice(0, 6).map((cat) => (
                    <div
                      key={`${cat.kind}-${cat.categoryId ?? cat.categoryName}`}
                      className="space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-foreground">
                          {cat.categoryName}{" "}
                          <span className="text-[10px] text-muted-foreground">
                            ({cat.kind === "INCOME" ? t("ledger.chipIncome") : t("ledger.chipExpense")} · {cat.txCount})
                          </span>
                        </span>
                        <span
                          dir="ltr"
                          className="tabular-nums shrink-0 font-display font-bold text-foreground"
                        >
                          {formatPKR(cat.totalAmount)} ({cat.sharePct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full border border-border/30 bg-secondary">
                        <div
                          className={`h-full ${
                            cat.kind === "INCOME"
                              ? "bg-mint"
                              : cat.kind === "KHARCHA"
                                ? "bg-amber-pop"
                                : "bg-coral"
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(4, cat.sharePct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {report.memberSpending && report.memberSpending.length > 0 ? (
              <div className="space-y-2 border-t border-border/15 pt-3">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                  <BarChart3 className="size-3.5 text-coral" />
                  <span>{t("budget.memberSpendTitle")}</span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {report.memberSpending.map((m) => (
                    <div key={m.userId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-foreground">
                          {m.userName}{" "}
                          <span className="text-[10px] text-muted-foreground">
                            ({m.txCount})
                          </span>
                        </span>
                        <span
                          dir="ltr"
                          className="tabular-nums shrink-0 font-display font-bold text-foreground"
                        >
                          {formatPKR(m.totalSpent)} ({m.sharePct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full border border-border/30 bg-secondary">
                        <div
                          className="h-full bg-cobalt"
                          style={{
                            width: `${Math.min(100, Math.max(4, m.sharePct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Filter Bar */}
      <section className="bento-card space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {visibleFilterChips.map((chip) => {
            const selected = activeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveChip(chip.id);
                  setPage(1);
                }}
                className={`bento-press min-h-10 cursor-pointer rounded-full border-[1.5px] px-3.5 text-xs font-bold ${
                  selected
                    ? "bento-pill border-border bg-mint text-[#141413]"
                    : "border-border/30 bg-secondary text-foreground hover:bg-secondary/80"
                }`}
              >
                {t(chip.labelKey)}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder={t("ledger.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background ps-10 pe-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
            />
          </div>

          <select
            aria-label="Filter by wallet"
            value={walletFilter}
            onChange={(e) => {
              setWalletFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground sm:col-span-3"
          >
            <option value="">{t("ledger.allWallets")}</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by party"
            value={partyFilter}
            onChange={(e) => {
              setPartyFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground sm:col-span-3"
          >
            <option value="">{t("ledger.allParties")}</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-2xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-sm font-semibold text-coral-strong dark:text-coral"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Transactions List */}
      <section className="bento-card overflow-hidden">
        {loading && transactions.length === 0 ? (
          <div className="space-y-3 p-5">
            <div className="h-16 animate-pulse rounded-xl bg-secondary" />
            <div className="h-16 animate-pulse rounded-xl bg-secondary" />
            <div className="h-16 animate-pulse rounded-xl bg-secondary" />
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-display text-base font-bold text-foreground">
              {t("ledger.noMatches")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("ledger.noMatchesSub")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/15">
            {transactions.map((tx) => {
              const isExpanded = Boolean(expandedIds[tx.id]);
              const isSplit = tx.lines.length > 1;
              const canVoidThis =
                canVoid &&
                tx.status === "POSTED" &&
                !tx.reversesTransactionId &&
                !tx.isReversed;

              const amountColor =
                tx.status === "VOIDED"
                  ? "text-muted-foreground line-through"
                  : tx.kind === "INCOME"
                    ? "text-mint-strong"
                    : tx.kind === "TRANSFER" || tx.kind === "SETTLEMENT"
                      ? "text-cobalt"
                      : "text-coral-strong dark:text-coral";

              return (
                <div key={tx.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-base font-extrabold text-foreground">
                          {tx.title}
                        </p>
                        <span className="rounded-full border border-border/40 bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                          {getTxKindLabel(locale, tx.kind)}
                        </span>
                        {tx.linkedWorkspaceTransferId ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-mint/40 px-2.5 py-0.5 text-[11px] font-bold text-[#141413]">
                            <ArrowLeftRight className="size-3" />
                            <span>{t("ledger.crossWorkspace")}</span>
                          </span>
                        ) : null}
                        {isSplit ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-cobalt/15 px-2.5 py-0.5 text-[11px] font-bold text-cobalt">
                            <Split className="size-3" />
                            <span>
                              {t("ledger.splitLines")} ({tx.lines.length})
                            </span>
                          </span>
                        ) : null}
                        {tx.status === "PENDING" ? (
                          <span className="rounded-full border border-border bg-amber-pop px-2.5 py-0.5 text-[11px] font-bold text-[#141413]">
                            {t("ledger.pendingApproval")}
                          </span>
                        ) : null}
                        {tx.status === "VOIDED" ? (
                          <span className="rounded-full border border-border/50 bg-coral/15 px-2.5 py-0.5 text-[11px] font-bold text-coral-strong">
                            {t("ledger.voided")}
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatShortDate(tx.occurredAt, locale)}{" "}
                        {t("ledger.byPrefix")}{" "}
                        {tx.createdByName}
                        {tx.partyName
                          ? ` — ${t("ledger.partyPrefix")} ${tx.partyName}`
                          : ""}
                        {tx.categoryName ? ` — ${tx.categoryName}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <span
                        dir="ltr"
                        className={`tabular-nums me-1 font-display text-lg font-extrabold ${amountColor}`}
                      >
                        {formatPKR(tx.totalAmount)}
                      </span>

                      {tx.status === "PENDING" && canApprove ? (
                        <button
                          type="button"
                          disabled={approvingId === tx.id}
                          onClick={() => void handleApprove(tx.id)}
                          className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-amber-pop px-3 text-xs font-bold text-[#141413] disabled:opacity-60"
                        >
                          <Check className="size-3.5" />
                          <span>
                            {approvingId === tx.id
                              ? t("ledger.approving")
                              : t("ledger.approveBtn")}
                          </span>
                        </button>
                      ) : null}

                      {canVoidThis ? (
                        <button
                          type="button"
                          onClick={() => {
                            setVoidTarget(tx);
                            setVoidReason("");
                          }}
                          className="bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-coral-strong hover:bg-coral/15"
                        >
                          <RotateCcw className="size-3.5" />
                          <span>{t("ledger.voidBtn")}</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => toggleExpand(tx.id)}
                        aria-expanded={isExpanded}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-border/30 bg-secondary px-2.5 text-xs font-bold text-foreground hover:bg-secondary/80"
                      >
                        <span>{t("ledger.linesBtn")}</span>
                        {isExpanded ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="mt-3 rounded-xl border-[1.5px] border-border/25 bg-secondary/45 p-3">
                      {tx.notes ? (
                        <p className="mb-2 text-xs text-muted-foreground">
                          {t("ledger.notePrefix")} {tx.notes}
                        </p>
                      ) : null}
                      <div className="space-y-1.5">
                        {tx.lines.map((line) => {
                          const deltaNum = Number(line.amountDelta);
                          return (
                            <div
                              key={line.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-foreground">
                                  {line.walletName
                                    ? `${t("ledger.walletPrefix")} ${line.walletName}`
                                    : `${t("ledger.partyPrefix")} ${line.partyName ?? ""}`}
                                </span>
                                {line.lineNote ? (
                                  <span className="ms-2 text-muted-foreground">
                                    ({line.lineNote})
                                  </span>
                                ) : null}
                              </div>
                              <span
                                className={`tabular-nums shrink-0 font-display font-extrabold ${
                                  deltaNum >= 0
                                    ? "text-mint-strong"
                                    : "text-coral-strong dark:text-coral"
                                }`}
                              >
                                {deltaNum >= 0 ? "+" : ""}
                                {formatPKR(line.amountDelta)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-border/15 px-5 py-3">
            <span className="tabular-nums text-xs font-semibold text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-foreground disabled:opacity-40"
              >
                <ChevronLeft className="size-4" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-foreground disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Immutable Void & Reverse Confirmation Dialog */}
      <Dialog
        open={Boolean(voidTarget)}
        onOpenChange={(open) => {
          if (!open) setVoidTarget(null);
        }}
      >
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              Void & Reverse Transaction
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Financial entries are never deleted. Voiding marks this entry as
              VOIDED, creates an exact inverse adjustment entry, and logs an
              audit trail.
            </DialogDescription>
          </DialogHeader>

          {voidTarget ? (
            <div className="mt-2 space-y-4">
              <div className="rounded-xl border border-border/30 bg-secondary/60 p-3 text-sm">
                <p className="font-display font-bold text-foreground">
                  {voidTarget.title}
                </p>
                <p className="tabular-nums mt-0.5 text-xs font-semibold text-muted-foreground">
                  Amount: {formatPKR(voidTarget.totalAmount)} ({voidTarget.lines.length} lines)
                </p>
              </div>

              <div>
                <label
                  htmlFor="void-reason"
                  className="mb-1.5 block text-sm font-semibold text-foreground"
                >
                  Reason (optional)
                </label>
                <input
                  id="void-reason"
                  type="text"
                  placeholder="e.g. Wrong amount entered or duplicate entry"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={voiding}
                  onClick={() => void handleConfirmVoid()}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-coral px-4 text-sm font-bold text-white hover:bg-coral/90 disabled:opacity-60"
                >
                  <RotateCcw className="size-4" />
                  <span>{voiding ? "Reversing..." : "Void & Reverse"}</span>
                </button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
