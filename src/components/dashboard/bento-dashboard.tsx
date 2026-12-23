"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlarmClock,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  Check,
  ClipboardCheck,
  HandCoins,
  Plus,
  ReceiptText,
  ShieldAlert,
  Split,
  Store,
  Sunrise,
  TrendingUp,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  getRoleLabel,
  getTxKindLabel,
  getWalletTypeLabel,
} from "@/lib/i18n";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";
import { AddWalletDialog } from "@/components/dashboard/add-wallet-dialog";
import { ContributorPortal } from "@/components/dashboard/contributor-portal";
import {
  CustodianRequestDialog,
  type CustodianRequestMode,
} from "@/components/dashboard/custodian-request-dialog";
import { MorningDigestDialog } from "@/components/dashboard/morning-digest-dialog";
import { MonthlyBudgetsSection } from "@/components/plan/monthly-budgets-section";
import { InvoiceBuilderSheet } from "@/components/units/invoice-builder-sheet";
import { InvoicePreviewDialog } from "@/components/units/invoice-preview-dialog";
import type { SalesInvoiceDTO } from "@/lib/invoices";
import { PartyKhattaSheet } from "@/components/people/party-khatta-sheet";
import {
  formatPKR,
  formatShortDate,
  type OwesItem,
  type WorkspaceSummaryData,
} from "@/lib/ledger-types";

export function BentoDashboard() {
  const {
    activeWorkspace,
    openQuickAdd,
    dataRevision,
    bumpDataRevision,
  } = useWorkspace();
  const { locale, t } = useLanguage();

  const [summary, setSummary] = React.useState<WorkspaceSummaryData | null>(null);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [approvingId, setApprovingId] = React.useState<string | null>(null);
  const [reviewingLogId, setReviewingLogId] = React.useState<string | null>(null);
  const [busyNudgeId, setBusyNudgeId] = React.useState<string | null>(null);
  const [walletDialogOpen, setWalletDialogOpen] = React.useState(false);
  const [custodianReqOpen, setCustodianReqOpen] = React.useState(false);
  const [custodianReqMode, setCustodianReqMode] =
    React.useState<CustodianRequestMode>("CASH_HANDOFF");
  const [khattaPartyId, setKhattaPartyId] = React.useState<string | null>(null);
  const [digestOpen, setDigestOpen] = React.useState(false);
  const [invoiceBuilderOpen, setInvoiceBuilderOpen] = React.useState(false);
  const [previewInvoice, setPreviewInvoice] =
    React.useState<SalesInvoiceDTO | null>(null);

  const workspaceId = activeWorkspace?.id ?? null;
  const fetchKey = workspaceId ? `${workspaceId}:${dataRevision}:${locale}` : null;

  React.useEffect(() => {
    if (!workspaceId || !fetchKey) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/summary?locale=${locale}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: WorkspaceSummaryData | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load workspace summary");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setSummary(payload.data);
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading dashboard summary");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, fetchKey, locale]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey && !summary;

  if (!activeWorkspace) {
    return (
      <section className="bento-card p-6 text-center">
        <h1 className="font-display text-xl font-extrabold text-foreground">
          No workspace selected yet
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create your first workspace from the top bar switcher to start tracking
          wallets and ledgers.
        </p>
      </section>
    );
  }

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
        setErrorMsg(payload.error?.message ?? "Could not approve entry");
        return;
      }
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error approving entry");
    } finally {
      setApprovingId(null);
    }
  };

  const handleReviewWorkLog = async (
    logId: string,
    action: "APPROVE" | "REJECT"
  ) => {
    setReviewingLogId(logId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/work-logs/${logId}/review`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not review work log");
        return;
      }
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error reviewing work log");
    } finally {
      setReviewingLogId(null);
    }
  };

  const handleConfirmScheduleNudge = async (scheduleId: string) => {
    setBusyNudgeId(scheduleId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/schedules/${scheduleId}/confirm`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not confirm schedule");
        return;
      }
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error confirming schedule");
    } finally {
      setBusyNudgeId(null);
    }
  };

  const handleSnoozeScheduleNudge = async (scheduleId: string) => {
    setBusyNudgeId(scheduleId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/schedules/${scheduleId}/snooze`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "SNOOZE_1D" }),
        }
      );
      if (res.ok) bumpDataRevision();
    } finally {
      setBusyNudgeId(null);
    }
  };

  // Dedicated Contributor Mobile Portal (e.g. Ustad Rafiq)
  if (
    summary &&
    activeWorkspace.role === "CONTRIBUTOR" &&
    summary.contributorSummary
  ) {
    return (
      <ContributorPortal
        workspaceId={activeWorkspace.id}
        workspaceName={activeWorkspace.name}
        data={summary.contributorSummary}
        onSubmitted={bumpDataRevision}
      />
    );
  }

  const handleQuickSettle = (item: OwesItem, side: "receive" | "pay") => {
    if (item.source === "CUSTODIAN_WALLET") {
      openQuickAdd({
        action: "transfer-cash",
        walletId: item.id,
        amount: item.amount,
        title: `Settle ${item.name}`,
        isCustodianSettlement: side === "pay",
      });
      return;
    }

    openQuickAdd({
      action: "settle-due",
      partyId: item.id,
      amount: item.amount,
      title: `Settle ${item.name}`,
      settleDirection: side,
    });
  };

  const toReceiveNum = Number(summary?.whoOwesWhom.toReceiveTotal ?? "0");
  const toPayNum = Number(summary?.whoOwesWhom.toPayTotal ?? "0");
  const netNum = Number(summary?.whoOwesWhom.netPosition ?? "0");
  const combinedFlow = toReceiveNum + toPayNum;
  const receiveShare =
    combinedFlow > 0 ? Math.round((toReceiveNum / combinedFlow) * 100) : 50;

  const custodianNetNum = Number(summary?.custodianFocus?.netBalance ?? "0");
  const showCustodianBanner =
    Boolean(summary?.custodianFocus) &&
    (activeWorkspace.role === "CUSTODIAN" ||
      summary?.permissions.isCustodianScoped);

  return (
    <div className="space-y-5">
      {/* Header + 1-Tap Shortcuts */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {activeWorkspace.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {getRoleLabel(locale, activeWorkspace.role)} {t("dash.inPrefix")}{" "}
            {activeWorkspace.tenantName}
          </p>
        </div>

        {!summary?.permissions.isCustodianScoped ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openQuickAdd("log-expense")}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
            >
              <ReceiptText className="size-4 text-coral" />
              <span>{t("action.logExpense")}</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd("record-sale")}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
            >
              <TrendingUp className="size-4 text-mint-strong" />
              <span>
                {getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha
                  ? t("action.addIncome")
                  : t("action.recordSale")}
              </span>
            </button>
            {!getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha ? (
              <>
                <button
                  type="button"
                  onClick={() => setInvoiceBuilderOpen(true)}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-mint px-3.5 text-xs font-extrabold text-[#141413] hover:bg-mint/90"
                >
                  <ReceiptText className="size-4" />
                  <span>{t("inv.newBillBtn")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openQuickAdd("give-kharcha")}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
                >
                  <HandCoins className="size-4 text-amber-pop" />
                  <span>{t("action.giveKharcha")}</span>
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-2xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-sm font-semibold text-coral-strong dark:text-coral"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Custodian Focus Banner (e.g. You as Custodian in Main Furniture Shop) */}
      {showCustodianBanner && summary?.custodianFocus ? (
        <section className="bento-card flex flex-col gap-3 bg-amber-soft/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:bg-amber-soft/40">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-border bg-amber-pop text-[#141413]">
              <ShieldAlert className="size-5" />
            </span>
            <div>
              <p className="font-display text-sm font-extrabold text-foreground">
                {t("dash.custodianFocus")} (
                {summary.custodianFocus.wallets.map((w) => w.name).join(", ")})
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
                {custodianNetNum < 0 ? (
                  <>
                    {activeWorkspace.name} {t("custReq.owesYou")}{" "}
                    <span dir="ltr">{formatPKR(Math.abs(custodianNetNum))}</span>
                  </>
                ) : custodianNetNum > 0 ? (
                  <>
                    {t("custReq.youHold")}{" "}
                    <span dir="ltr">{formatPKR(custodianNetNum)}</span>{" "}
                    {t("custReq.forWorkspace")} {activeWorkspace.name}
                  </>
                ) : (
                  t("custReq.settled")
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {summary.permissions.isCustodianScoped ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCustodianReqMode("CASH_HANDOFF");
                    setCustodianReqOpen(true);
                  }}
                  className="bento-pill bento-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cobalt px-3.5 text-xs font-bold text-white hover:bg-cobalt/90"
                >
                  <ArrowLeftRight className="size-4" />
                  <span>{t("custReq.handoffBtn")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustodianReqMode("SUPPLIER_PAYOUT");
                    setCustodianReqOpen(true);
                  }}
                  className="bento-pill bento-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
                >
                  <Store className="size-4 text-cobalt" />
                  <span>{t("custReq.supplierBtn")}</span>
                </button>
              </>
            ) : custodianNetNum !== 0 ? (
              <button
                type="button"
                onClick={() =>
                  openQuickAdd({
                    action: "transfer-cash",
                    walletId: summary.custodianFocus!.wallets[0]?.id,
                    amount: Math.abs(custodianNetNum).toFixed(2),
                    title: `Settle ${summary.custodianFocus!.wallets[0]?.name ?? "Custodian"}`,
                    isCustodianSettlement: custodianNetNum < 0,
                  })
                }
                className="bento-pill bento-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#141413] px-4 text-xs font-bold text-[#FAF8F4]"
              >
                <ArrowLeftRight className="size-4" />
                <span>{t("dash.settleNow")}</span>
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-56 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-7" />
          <div className="h-56 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-5" />
          <div className="h-56 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-5" />
          <div className="h-56 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-7" />
        </div>
      ) : summary ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1: My Wallets Bento Card (7 cols) */}
          <section
            aria-labelledby="wallets-heading"
            className="bento-card overflow-hidden lg:col-span-7"
          >
            <div className="border-b-[1.5px] border-border bg-mint p-5 text-[#141413] sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="wallets-heading"
                    className="font-display text-sm font-bold text-[#141413]/80"
                  >
                    {t("dash.cashOnHand")}
                  </h2>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-1 text-start font-display text-3xl font-extrabold tracking-tight sm:text-4xl"
                  >
                    {formatPKR(summary.totalCashOnHand)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {summary.permissions.canManageWallets ? (
                    <button
                      type="button"
                      onClick={() => setWalletDialogOpen(true)}
                      className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-[#141413] hover:bg-white/90"
                    >
                      <Plus className="size-4" />
                      <span>{t("dash.addWallet")}</span>
                    </button>
                  ) : null}
                  {summary.wallets.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => openQuickAdd("transfer-cash")}
                      className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-[#141413] px-3.5 text-xs font-bold text-[#FAF8F4] hover:bg-[#141413]/90"
                    >
                      <ArrowLeftRight className="size-4" />
                      <span>{t("dash.transferShort")}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              {summary.wallets.length === 0 ? (
                summary.permissions.isCustodianScoped ? (
                  <div className="rounded-xl border-[1.5px] border-dashed border-border bg-amber-soft/35 p-4 text-start">
                    <p className="font-display text-sm font-extrabold text-foreground">
                      {t("dash.custodianNoWalletTitle")}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("dash.custodianNoWalletDesc")}
                    </p>
                  </div>
                ) : (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    {t("dash.noWalletsRole")}
                  </p>
                )
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {summary.wallets.map((wallet) => {
                    const bal = Number(wallet.currentBalance);
                    return (
                      <div
                        key={wallet.id}
                        className={`rounded-xl border-[1.5px] p-3.5 ${
                          wallet.isExternalCustodian
                            ? "border-border bg-amber-soft/35 dark:bg-amber-soft/20"
                            : "border-border/25 bg-secondary/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-foreground">
                            <Wallet className="size-3.5 shrink-0" />
                            <span className="truncate">{wallet.name}</span>
                          </span>
                          {wallet.isExternalCustodian ? (
                            <span className="shrink-0 rounded-full border border-border bg-amber-pop px-2 py-0.5 text-[10px] font-bold text-[#141413]">
                              {t("dash.custodianBadge")}
                            </span>
                          ) : null}
                        </div>
                        <p
                          dir="ltr"
                          className={`tabular-nums mt-1.5 text-start font-display text-lg font-extrabold ${
                            bal < 0
                              ? "text-coral-strong dark:text-coral"
                              : "text-foreground"
                          }`}
                        >
                          {formatPKR(wallet.currentBalance)}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {wallet.ownerName ?? getWalletTypeLabel(locale, wallet.type)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Card 2: Live "Who Owes Whom" Bento Card (5 cols) */}
          <section
            aria-labelledby="owes-heading"
            className="bento-card flex flex-col justify-between p-5 lg:col-span-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="owes-heading"
                  className="font-display text-base font-extrabold text-foreground"
                >
                  {t("dash.whoOwesWhom")}
                </h2>
                <span
                  className={`tabular-nums rounded-full border border-border px-2.5 py-0.5 text-xs font-bold ${
                    netNum >= 0
                      ? "bg-mint text-[#141413]"
                      : "bg-coral text-white"
                  }`}
                >
                  {t("dash.netLabel")}{" "}
                  <span dir="ltr">
                    {netNum >= 0 ? "+" : ""}
                    {formatPKR(summary.whoOwesWhom.netPosition)}
                  </span>
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border-[1.5px] border-border bg-mint/25 p-3 dark:bg-mint/10">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-mint-strong">
                    <ArrowDownLeft className="size-4 shrink-0" />
                    <span>{t("dash.toReceive")}</span>
                  </div>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-1.5 text-start font-display text-xl font-extrabold text-foreground"
                  >
                    {formatPKR(summary.whoOwesWhom.toReceiveTotal)}
                  </p>
                </div>

                <div className="rounded-2xl border-[1.5px] border-border bg-coral/12 p-3 dark:bg-coral/15">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-coral-strong dark:text-coral">
                    <ArrowUpRight className="size-4 shrink-0" />
                    <span>{t("dash.toPay")}</span>
                  </div>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-1.5 text-start font-display text-xl font-extrabold text-foreground"
                  >
                    {formatPKR(summary.whoOwesWhom.toPayTotal)}
                  </p>
                </div>
              </div>

              <div className="mt-3">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full border border-border bg-secondary">
                  <div
                    className="h-full bg-mint transition-[width] duration-200"
                    style={{ width: `${receiveShare}%` }}
                  />
                  <div className="h-full flex-1 bg-coral" />
                </div>
              </div>

              {/* Itemized Top Balances with 1-Tap Settle */}
              <div className="mt-4 space-y-2">
                {summary.whoOwesWhom.receivables.slice(0, 2).map((item) => (
                  <div
                    key={`rec-${item.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/25 bg-background px-3 py-2"
                  >
                    <div className="min-w-0">
                      {item.source === "PARTY" ? (
                        <button
                          type="button"
                          onClick={() => setKhattaPartyId(item.id)}
                          className="block max-w-full cursor-pointer truncate text-start text-xs font-bold text-foreground underline-offset-2 hover:text-cobalt hover:underline"
                        >
                          {item.name}
                        </button>
                      ) : (
                        <p className="truncate text-xs font-bold text-foreground">
                          {item.name}
                        </p>
                      )}
                      <p className="truncate text-[11px] text-mint-strong">
                        {t("agr.owesShop")}{" "}
                        <span dir="ltr">{formatPKR(item.amount)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickSettle(item, "receive")}
                      className="bento-press min-h-9 shrink-0 cursor-pointer rounded-lg border-[1.5px] border-border bg-mint px-2.5 text-[11px] font-bold text-[#141413]"
                    >
                      {t("dash.settle")}
                    </button>
                  </div>
                ))}

                {summary.whoOwesWhom.payables.slice(0, 3).map((item) => (
                  <div
                    key={`pay-${item.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/25 bg-background px-3 py-2"
                  >
                    <div className="min-w-0">
                      {item.source === "PARTY" ? (
                        <button
                          type="button"
                          onClick={() => setKhattaPartyId(item.id)}
                          className="block max-w-full cursor-pointer truncate text-start text-xs font-bold text-foreground underline-offset-2 hover:text-cobalt hover:underline"
                        >
                          {item.name}
                        </button>
                      ) : (
                        <p className="truncate text-xs font-bold text-foreground">
                          {item.name}
                        </p>
                      )}
                      <p className="truncate text-[11px] text-coral-strong dark:text-coral">
                        {t("agr.shopOwes")}{" "}
                        <span dir="ltr">{formatPKR(item.amount)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickSettle(item, "pay")}
                      className="bento-press min-h-9 shrink-0 cursor-pointer rounded-lg border-[1.5px] border-border bg-coral px-2.5 text-[11px] font-bold text-white"
                    >
                      {t("dash.settle")}
                    </button>
                  </div>
                ))}

                {summary.whoOwesWhom.receivables.length === 0 &&
                summary.whoOwesWhom.payables.length === 0 ? (
                  <p className="py-2 text-center text-xs text-muted-foreground">
                    {getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha
                      ? t("dash.whoOwesEmptyHome")
                      : t("dash.allPartiesSettled")}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Card 3: Unified Smart Nudges (5 cols) + Pending Approvals */}
          <div className="space-y-5 lg:col-span-5">
            <section
              aria-labelledby="nudges-heading"
              className="bento-card p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-coral text-white">
                    <BellRing className="size-4" />
                  </span>
                  <div>
                    <h2
                      id="nudges-heading"
                      className="font-display text-base font-extrabold text-foreground"
                    >
                      {t("dash.smartNudges")}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha
                        ? t("dash.nudgesSubHome")
                        : t("dash.nudgesSubtitle")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {summary.permissions.canApprove ? (
                    <button
                      type="button"
                      onClick={() => setDigestOpen(true)}
                      className="bento-press inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-amber-soft px-2.5 text-xs font-extrabold text-[#141413]"
                    >
                      <Sunrise className="size-3.5 text-amber-pop" />
                      <span>{t("dash.morningDigest")}</span>
                    </button>
                  ) : null}
                  <Link
                    href="/plan"
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-border/40 bg-secondary px-2.5 text-xs font-bold text-foreground hover:bg-secondary/80"
                  >
                    <CalendarClock className="size-3.5 text-cobalt" />
                    <span>{t("nav.planShort")} ({summary.upcomingSchedulesCount})</span>
                  </Link>
                </div>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {summary.smartNudges.length > 0 ? (
                  summary.smartNudges.map((nudge) => {
                    const isUrgent = nudge.priority === "URGENT";
                    const scheduleId = nudge.meta?.scheduleId;
                    const isBusy = Boolean(scheduleId && busyNudgeId === scheduleId);

                    return (
                      <div
                        key={nudge.id}
                        className={`rounded-2xl border-[1.5px] border-border p-3 ${
                          isUrgent
                            ? "bg-coral/10 dark:bg-coral/15"
                            : "bg-background"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-display text-xs font-extrabold text-foreground">
                              {nudge.type === "LOW_STOCK" ? (
                                <AlertTriangle className="size-3.5 shrink-0 text-coral" />
                              ) : nudge.type === "ASSET_MAINTENANCE_DUE" ? (
                                <Wrench className="size-3.5 shrink-0 text-amber-pop" />
                              ) : (
                                <BellRing className="size-3.5 shrink-0 text-coral" />
                              )}
                              <span className="truncate">{nudge.title}</span>
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {nudge.subtitle}
                            </p>
                          </div>
                          {nudge.amount ? (
                            <span className="tabular-nums shrink-0 font-display text-xs font-extrabold text-foreground">
                              {formatPKR(nudge.amount)}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5">
                          {nudge.type === "SCHEDULE_DUE" && scheduleId ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleSnoozeScheduleNudge(scheduleId)
                                }
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border/40 bg-secondary px-2.5 text-[11px] font-bold text-foreground hover:bg-secondary/80 disabled:opacity-60"
                              >
                                <AlarmClock className="size-3" />
                                <span>{t("dash.snooze")}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleConfirmScheduleNudge(scheduleId)
                                }
                                className="bento-pill bento-press inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-mint px-3 text-[11px] font-bold text-[#141413] disabled:opacity-60"
                              >
                                <Check className="size-3.5" />
                                <span className="tabular-nums">
                                  {isBusy ? (
                                    t("units.posting")
                                  ) : nudge.amount ? (
                                    <>
                                      {t("plan.confirmPrefix")}{" "}
                                      <span dir="ltr">{formatPKR(nudge.amount)}</span>
                                    </>
                                  ) : (
                                    t("plan.confirmPrefix")
                                  )}
                                </span>
                              </button>
                            </>
                          ) : nudge.type === "ASSET_MAINTENANCE_DUE" ? (
                            <Link
                              href={`/plan?tab=assets${nudge.meta?.assetId ? `&asset=${nudge.meta.assetId}` : ""}`}
                              className="bento-pill bento-press inline-flex min-h-9 items-center rounded-lg bg-amber-pop px-3 text-[11px] font-bold text-[#141413]"
                            >
                              {t("dash.openAsset")}
                            </Link>
                          ) : nudge.type === "LOW_STOCK" ? (
                            <Link
                              href="/units?lowStock=1"
                              className="bento-pill bento-press inline-flex min-h-9 items-center rounded-lg bg-mint px-3 text-[11px] font-bold text-[#141413]"
                            >
                              {t("dash.restock")}
                            </Link>
                          ) : nudge.type === "SETTLEMENT_DUE" ? (
                            <Link
                              href="/people"
                              className="bento-pill bento-press inline-flex min-h-9 items-center rounded-lg bg-cobalt px-3 text-[11px] font-bold text-white"
                            >
                              {t("dash.settle")}
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="rounded-xl border border-border/20 bg-secondary/40 p-3 text-xs font-medium text-muted-foreground">
                    {getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha
                      ? t("dash.nudgesEmptyHome")
                      : t("dash.allUpToDate")}
                  </p>
                )}
              </div>
            </section>

            <section
              aria-labelledby="approvals-heading"
              className="bento-card p-5"
            >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-amber-pop text-[#141413]">
                  <ClipboardCheck className="size-4" />
                </span>
                <div>
                  <h2
                    id="approvals-heading"
                    className="font-display text-base font-extrabold text-foreground"
                  >
                    {t("dash.pendingApprovals")}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha
                      ? t("dash.approvalsSubHome")
                      : t("dash.approvalsSubtitle")}
                  </p>
                </div>
              </div>
              <span className="tabular-nums rounded-full border border-border bg-amber-soft px-2.5 py-0.5 text-xs font-bold text-[#141413] dark:text-[#FDE68A]">
                {summary.pendingCount} {t("agr.pendingBadge")}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {summary.pendingApprovals.length === 0 &&
              summary.pendingWorkLogs.length === 0 ? (
                <p className="rounded-xl border border-border/20 bg-secondary/40 p-4 text-center text-xs font-medium text-muted-foreground">
                  {t("dash.noPendingApprovals")}
                </p>
              ) : (
                <>
                  {/* Pending Work / Fleet / Partner Logs */}
                  {summary.pendingWorkLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl border-[1.5px] border-border bg-background p-3.5"
                    >
                      <div className="flex items-start gap-3">
                        {log.photoUrls[0] ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={log.photoUrls[0]}
                            alt={log.title}
                            className="size-12 shrink-0 rounded-xl border border-border object-cover"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-[#141413]">
                              {log.partyName}
                            </span>
                            {log.unitCode ? (
                              <span className="rounded-md border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                                {log.unitCode}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 font-display text-sm font-bold text-foreground">
                            {log.title}
                          </p>
                          <p
                            dir="ltr"
                            className="tabular-nums mt-0.5 text-start text-[11px] text-muted-foreground"
                          >
                            {formatPKR(log.grossAmount)}
                            {Number(log.deductionAmount) > 0
                              ? ` - ${formatPKR(log.deductionAmount)}`
                              : ""}{" "}
                            = {formatPKR(log.payableAmount)}
                          </p>
                        </div>
                        <span
                          dir="ltr"
                          className="tabular-nums shrink-0 font-display text-sm font-extrabold text-foreground"
                        >
                          {formatPKR(log.payableAmount)}
                        </span>
                      </div>

                      {summary.permissions.canApprove ? (
                        <div className="mt-3 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={reviewingLogId === log.id}
                            onClick={() =>
                              void handleReviewWorkLog(log.id, "REJECT")
                            }
                            className="bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-coral-strong hover:bg-coral/15 disabled:opacity-60"
                          >
                            <X className="size-3.5" />
                            <span>{t("dash.reject")}</span>
                          </button>
                          <button
                            type="button"
                            disabled={reviewingLogId === log.id}
                            onClick={() =>
                              void handleReviewWorkLog(log.id, "APPROVE")
                            }
                            className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-mint px-3.5 text-xs font-bold text-[#141413] hover:bg-mint/90 disabled:opacity-60"
                          >
                            <Check className="size-4" />
                            <span>
                              {reviewingLogId === log.id
                                ? t("units.posting")
                                : t("dash.approve")}
                            </span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}

                  {/* Pending Direct Transactions */}
                  {summary.pendingApprovals.map((tx) => (
                    <div
                      key={tx.id}
                      className="rounded-2xl border-[1.5px] border-border bg-background p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-foreground">
                            {tx.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {t("dash.submittedBy")} {tx.createdByName} (
                            {formatShortDate(tx.occurredAt, locale)})
                          </p>
                        </div>
                        <span
                          dir="ltr"
                          className="tabular-nums shrink-0 font-display text-sm font-extrabold text-foreground"
                        >
                          {formatPKR(tx.totalAmount)}
                        </span>
                      </div>

                      {tx.notes ? (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {tx.notes}
                        </p>
                      ) : null}

                      {summary.permissions.canApprove ? (
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            disabled={approvingId === tx.id}
                            onClick={() => void handleApprove(tx.id)}
                            className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-pop px-4 text-xs font-bold text-[#141413] hover:bg-amber-pop/90 disabled:opacity-60"
                          >
                            <Check className="size-4" />
                            <span>
                              {approvingId === tx.id
                                ? t("dash.approving")
                                : t("dash.oneTapApprove")}
                            </span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </>
              )}
            </div>
            </section>
          </div>

          {/* Card 4: Recent Activity Bento Card (7 cols) */}
          <section
            aria-labelledby="recent-heading"
            className="bento-card p-5 lg:col-span-7"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2
                  id="recent-heading"
                  className="font-display text-base font-extrabold text-foreground"
                >
                  {t("dash.recentActivity")}
                </h2>
                <p className="tabular-nums text-xs text-muted-foreground">
                  {t("dash.postedIn")}{" "}
                  <span dir="ltr">{formatPKR(summary.totals.postedIncome)}</span>{" "}
                  | {t("dash.outPrefix")}{" "}
                  <span dir="ltr">{formatPKR(summary.totals.postedExpense)}</span>
                </p>
              </div>
              <Link
                href="/ledger"
                className="inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-bold text-cobalt hover:bg-secondary"
              >
                {t("dash.fullLedger")}
              </Link>
            </div>

            <div className="mt-3 divide-y divide-border/15">
              {summary.recentTransactions.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("dash.noEntriesYet")}
                </p>
              ) : (
                summary.recentTransactions.map((tx) => {
                  const isSplit = tx.lines.length > 1;
                  const amountColor =
                    tx.status === "VOIDED"
                      ? "text-muted-foreground line-through"
                      : tx.kind === "INCOME"
                        ? "text-mint-strong"
                        : tx.kind === "TRANSFER" || tx.kind === "SETTLEMENT"
                          ? "text-cobalt"
                          : "text-coral-strong dark:text-coral";

                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-foreground">
                            {tx.title}
                          </p>
                          {isSplit ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                              <Split className="size-3" />
                              <span>
                                {t("dash.splitBadge")} ({tx.lines.length})
                              </span>
                            </span>
                          ) : null}
                          {tx.status === "PENDING" ? (
                            <span className="rounded-full border border-border bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-[#141413]">
                              {t("dash.pendingTag")}
                            </span>
                          ) : null}
                          {tx.status === "VOIDED" ? (
                            <span className="rounded-full border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                              {t("dash.voidedTag")}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {getTxKindLabel(locale, tx.kind)}
                          {tx.partyName ? ` — ${tx.partyName}` : ""} (
                          {formatShortDate(tx.occurredAt, locale)})
                        </p>
                      </div>

                      <span
                        dir="ltr"
                        className={`tabular-nums shrink-0 font-display text-sm font-extrabold sm:text-base ${amountColor}`}
                      >
                        {formatPKR(tx.totalAmount)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : null}

      {summary && !summary.permissions.isCustodianScoped ? (
        <MonthlyBudgetsSection compact />
      ) : null}

      <InvoiceBuilderSheet
        open={invoiceBuilderOpen}
        onOpenChange={setInvoiceBuilderOpen}
        onCreated={(inv) => setPreviewInvoice(inv)}
      />

      <InvoicePreviewDialog
        invoice={previewInvoice}
        workspaceName={activeWorkspace.name}
        onClose={() => setPreviewInvoice(null)}
        onVoided={(voided) => setPreviewInvoice(voided)}
      />

      <AddWalletDialog
        open={walletDialogOpen}
        onOpenChange={setWalletDialogOpen}
        workspaceId={activeWorkspace.id}
        onCreated={bumpDataRevision}
      />

      <PartyKhattaSheet
        workspaceId={activeWorkspace.id}
        partyId={khattaPartyId}
        onClose={() => setKhattaPartyId(null)}
      />

      <MorningDigestDialog
        open={digestOpen}
        onOpenChange={setDigestOpen}
        workspaceId={activeWorkspace.id}
      />

      <CustodianRequestDialog
        open={custodianReqOpen}
        initialMode={custodianReqMode}
        workspaceId={activeWorkspace.id}
        workspaceName={activeWorkspace.name}
        onOpenChange={setCustodianReqOpen}
        onSubmitted={bumpDataRevision}
      />
    </div>
  );
}
