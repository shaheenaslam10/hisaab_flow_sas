"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  Printer,
  Receipt,
  Sparkles,
  Upload,
} from "lucide-react";
import type {
  BillingCycle,
  MonetizationMode,
  PaymentMethod,
  SubscriptionPaymentStatus,
} from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";
import { compressImageToWebP } from "@/lib/image-compress";
import type {
  EffectivePlanAccess,
  PlanConfigDTO,
  TenantBillingPaymentDTO,
} from "@/lib/billing-helpers";
import type { TenantPlanUsageDTO } from "@/lib/plan-limits";
import { formatPKR, formatShortDate } from "@/lib/ledger-types";

interface BillingStatusPayload {
  tenantId: string;
  tenantName: string;
  monetizationMode: MonetizationMode;
  trialDays: number;
  graceDays: number;
  effective: EffectivePlanAccess;
  usage: TenantPlanUsageDTO;
  plans: PlanConfigDTO[];
  paymentInstructions: {
    jazzcashTitle: string | null;
    jazzcashNumber: string | null;
    easypaisaTitle: string | null;
    easypaisaNumber: string | null;
    bankName: string | null;
    bankTitle: string | null;
    bankIban: string | null;
    supportWhatsapp: string | null;
  };
  payments: TenantBillingPaymentDTO[];
}

const PAYMENT_STATUS_CLASSES: Record<SubscriptionPaymentStatus, string> = {
  PENDING: "bg-amber-pop text-[#141413]",
  APPROVED: "bg-mint text-[#141413]",
  REJECTED: "bg-coral text-white",
};

export function BillingTab() {
  const { locale, t } = useLanguage();
  const [data, setData] = React.useState<BillingStatusPayload | null>(null);
  const [fetchTick, setFetchTick] = React.useState(0);
  const [loadedTick, setLoadedTick] = React.useState(-1);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = React.useState<string | null>(null);

  const loading = loadedTick !== fetchTick && !data;

  const [cycle, setCycle] = React.useState<BillingCycle>("MONTHLY");
  const [upgradePlan, setUpgradePlan] = React.useState<"PRO" | "ENTERPRISE">(
    "PRO"
  );
  const [upgradeOpen, setUpgradeOpen] = React.useState(false);

  // Payment proof submission state
  const [paymentMethod, setPaymentMethod] =
    React.useState<PaymentMethod>("JAZZCASH");
  const [transactionRef, setTransactionRef] = React.useState("");
  const [proofFile, setProofFile] = React.useState<File | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitErr, setSubmitErr] = React.useState<string | null>(null);

  // Printable receipt state
  const [receiptPayment, setReceiptPayment] =
    React.useState<TenantBillingPaymentDTO | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/billing/status", {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: BillingStatusPayload | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load billing status");
        } else {
          setErrorMsg(null);
          setData(payload.data);
        }
        setLoadedTick(fetchTick);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading billing details");
        setLoadedTick(fetchTick);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchTick]);

  const openUpgradeDialog = (targetPlan: "PRO" | "ENTERPRISE") => {
    setUpgradePlan(targetPlan);
    setSubmitErr(null);
    setTransactionRef("");
    setProofFile(null);
    setUpgradeOpen(true);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    if (transactionRef.trim().length < 3) {
      setSubmitErr("Enter a valid transaction reference ID");
      return;
    }

    setSubmitting(true);
    setSubmitErr(null);
    setBannerMsg(null);
    try {
      const formData = new FormData();
      formData.append("tenantId", data.tenantId);
      formData.append("requestedPlan", upgradePlan);
      formData.append("billingCycle", cycle);
      formData.append("paymentMethod", paymentMethod);
      formData.append("transactionRef", transactionRef.trim());

      if (proofFile) {
        const compressed = await compressImageToWebP(proofFile);
        formData.append("proof", compressed);
      }

      const res = await fetch("/api/v1/billing/payments", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const payload = (await res.json()) as {
        error?: { message: string } | null;
      };
      if (!res.ok) {
        setSubmitErr(
          payload.error?.message ?? "Could not submit payment proof"
        );
        return;
      }

      setUpgradeOpen(false);
      setBannerMsg(t("billing.submittedSuccess"));
      setFetchTick((n) => n + 1);
    } catch {
      setSubmitErr("Network error submitting payment proof");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-40 animate-pulse rounded-2xl bg-secondary" />
        <div className="h-40 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div
        role="alert"
        className="max-w-2xl rounded-2xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-xs font-bold text-coral-strong"
      >
        {errorMsg ?? "Billing information unavailable"}
      </div>
    );
  }

  const { monetizationMode, effective, usage, plans, paymentInstructions, payments } =
    data;

  const selectedPlanCfg =
    plans.find((p) => p.plan === upgradePlan) ??
    plans.find((p) => p.plan === "PRO");
  const selectedPrice = selectedPlanCfg
    ? cycle === "YEARLY"
      ? selectedPlanCfg.yearlyPricePkr
      : selectedPlanCfg.monthlyPricePkr
    : "0";

  const hasAnyPaymentChannel = Boolean(
    paymentInstructions.jazzcashNumber ||
      paymentInstructions.easypaisaNumber ||
      paymentInstructions.bankIban
  );

  const renderUsageBars = () => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {[
        {
          label: t("planUsage.workspaces"),
          used: usage.workspacesUsed,
          max: usage.maxWorkspaces,
        },
        {
          label: t("planUsage.members"),
          used: usage.membersUsed,
          max: usage.maxMembers,
        },
      ].map((bar) => {
        const pct =
          bar.max > 0 ? Math.min(100, Math.round((bar.used / bar.max) * 100)) : 0;
        const fill =
          pct >= 100 ? "bg-coral" : pct >= 80 ? "bg-amber-pop" : "bg-mint";
        return (
          <div
            key={bar.label}
            className="space-y-1.5 rounded-xl border border-border/25 bg-background p-3"
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-foreground">{bar.label}</span>
              <span dir="ltr" className="tabular-nums text-muted-foreground">
                {bar.used} / {bar.max}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-border bg-secondary">
              <div
                className={`h-full ${fill}`}
                style={{ width: `${Math.max(5, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="max-w-4xl space-y-6">
      {bannerMsg ? (
        <div className="flex items-center gap-2 rounded-2xl border-[1.5px] border-border bg-mint px-4 py-3 text-xs font-extrabold text-[#141413]">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      ) : null}

      {/* Top Status Card — Mode Aware */}
      {monetizationMode === "FREE_LAUNCH" ? (
        <section className="bento-card space-y-4 bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-mint px-3 py-1 font-display text-xs font-extrabold text-[#141413]">
                <Sparkles className="size-3.5" />
                <span>{t("billing.earlyAccessTitle")}</span>
              </div>
              <h2 className="font-display text-xl font-extrabold text-foreground">
                {data.tenantName}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("billing.earlyAccessDesc")}
              </p>
            </div>

            {effective.isCompFree ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-border bg-amber-pop px-3 py-1 font-display text-xs font-extrabold text-[#141413]">
                <Crown className="size-3.5" />
                <span>{t("billing.vipBadge")}</span>
              </span>
            ) : null}
          </div>

          {renderUsageBars()}
        </section>
      ) : (
        <section className="bento-card space-y-4 bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border bg-cobalt px-3 py-0.5 font-display text-xs font-extrabold text-white">
                  {t("billing.currentPlan")}: {effective.effectivePlan}
                </span>

                {effective.isCompFree ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-amber-pop px-3 py-0.5 font-display text-xs font-extrabold text-[#141413]">
                    <Crown className="size-3.5" />
                    <span>{t("billing.vipBadge")}</span>
                  </span>
                ) : effective.accessSource === "TRIAL" ? (
                  <span className="rounded-full border border-border bg-mint px-2.5 py-0.5 text-xs font-extrabold text-[#141413]">
                    {t("billing.statusTrial")}
                  </span>
                ) : effective.accessSource === "GRACE" ? (
                  <span className="rounded-full border border-border bg-amber-pop px-2.5 py-0.5 text-xs font-extrabold text-[#141413]">
                    {t("billing.statusGrace")}
                  </span>
                ) : effective.isExpired ? (
                  <span className="rounded-full border border-border bg-coral px-2.5 py-0.5 text-xs font-extrabold text-white">
                    {t("billing.statusExpired")}
                  </span>
                ) : null}
              </div>

              <h2 className="font-display text-xl font-extrabold text-foreground">
                {data.tenantName}
              </h2>

              {effective.isCompFree ? (
                <p className="text-xs font-semibold text-muted-foreground">
                  {t("billing.vipDesc")}{" "}
                  {effective.compNote ? `(${effective.compNote}) · ` : ""}
                  {effective.compExpiresAt
                    ? formatShortDate(effective.compExpiresAt)
                    : t("billing.vipLifetime")}
                </p>
              ) : effective.periodEnd ? (
                <p className="text-xs text-muted-foreground">
                  {effective.daysRemaining !== null
                    ? `${t("billing.expiringBannerPrefix")} ${effective.daysRemaining} ${t("billing.expiringBannerDays")} · `
                    : ""}
                  {formatShortDate(effective.periodEnd)}
                </p>
              ) : null}
            </div>
          </div>

          {effective.isExpired && !effective.isCompFree ? (
            <div className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-border bg-coral/15 p-3.5 text-xs font-bold text-coral-strong">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{t("billing.expiredBanner")}</span>
            </div>
          ) : null}

          {renderUsageBars()}
        </section>
      )}

      {/* Plans Comparison & Upgrade — Shown ONLY in FREEMIUM for non-Comp accounts */}
      {monetizationMode === "FREEMIUM" && !effective.isCompFree ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CreditCard className="size-5 text-cobalt" />
              <h3 className="font-display text-lg font-extrabold text-foreground">
                {t("billing.tabTitle")}
              </h3>
            </div>

            <div className="inline-flex rounded-xl border-[1.5px] border-border bg-card p-1">
              <button
                type="button"
                onClick={() => setCycle("MONTHLY")}
                className={`min-h-9 cursor-pointer rounded-lg px-3.5 text-xs font-extrabold ${
                  cycle === "MONTHLY"
                    ? "bg-mint text-[#141413]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("billing.monthly")}
              </button>
              <button
                type="button"
                onClick={() => setCycle("YEARLY")}
                className={`min-h-9 cursor-pointer rounded-lg px-3.5 text-xs font-extrabold ${
                  cycle === "YEARLY"
                    ? "bg-mint text-[#141413]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("billing.yearly")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((p) => {
              const price =
                cycle === "YEARLY" ? p.yearlyPricePkr : p.monthlyPricePkr;
              const isCurrent = effective.effectivePlan === p.plan;
              const title =
                locale === "ur" ? p.displayNameUr : p.displayName;

              return (
                <div
                  key={p.plan}
                  className={`bento-card flex flex-col justify-between p-5 ${
                    p.plan === "PRO" ? "bg-mint/20" : "bg-card"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-lg font-extrabold text-foreground">
                        {title}
                      </h4>
                      {isCurrent ? (
                        <span className="rounded-full border border-border bg-mint px-2.5 py-0.5 text-[10px] font-extrabold text-[#141413]">
                          {t("billing.currentPlan")}
                        </span>
                      ) : null}
                    </div>

                    <p className="font-display text-2xl font-extrabold text-foreground">
                      <span dir="ltr" className="tabular-nums">
                        {Number(price) <= 0 ? "Rs. 0" : formatPKR(price)}
                      </span>
                      <span className="ms-1 text-xs font-semibold text-muted-foreground">
                        / {cycle === "YEARLY" ? t("billing.yearly") : t("billing.monthly")}
                      </span>
                    </p>

                    <ul className="space-y-1.5 border-t border-border/15 pt-3 text-xs font-semibold text-foreground">
                      <li className="flex items-center gap-2">
                        <Check className="size-3.5 shrink-0 text-cobalt" />
                        <span>
                          {p.maxWorkspaces} {t("planUsage.workspaces")} ·{" "}
                          {p.maxMembers} {t("planUsage.members")}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="size-3.5 shrink-0 text-cobalt" />
                        <span>
                          {p.featureFlags.multiItemInvoices ? "✓" : "—"} Multi-Item Invoices
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="size-3.5 shrink-0 text-cobalt" />
                        <span>
                          {p.featureFlags.agreementsAndFleet ? "✓" : "—"} Workers, Fleet & Partners
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="size-3.5 shrink-0 text-cobalt" />
                        <span>
                          {p.featureFlags.fullBackups ? "✓" : "—"} {t("backup.title")}
                        </span>
                      </li>
                    </ul>
                  </div>

                  {p.plan !== "FREE" ? (
                    <button
                      type="button"
                      onClick={() =>
                        openUpgradeDialog(p.plan as "PRO" | "ENTERPRISE")
                      }
                      className="bento-pill bento-press mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cobalt px-4 font-display text-xs font-extrabold text-white"
                    >
                      <CreditCard className="size-4" />
                      <span>{t("billing.upgradeRenewBtn")}</span>
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Billing History (shown if payments exist OR in FREEMIUM) */}
      {payments.length > 0 || monetizationMode === "FREEMIUM" ? (
        <section className="bento-card space-y-4 bg-card p-5">
          <div className="flex items-center gap-2">
            <Receipt className="size-4 text-cobalt" />
            <h3 className="font-display text-base font-extrabold text-foreground">
              {t("billing.historyTitle")}
            </h3>
          </div>

          {payments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("billing.noPayments")}
            </p>
          ) : (
            <div className="divide-y divide-border/15">
              {payments.map((pay) => (
                <div
                  key={pay.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-foreground">
                        {pay.requestedPlan} ({pay.billingCycle})
                      </span>
                      <span
                        className={`rounded-full border border-border px-2 py-0.5 text-[10px] font-extrabold ${PAYMENT_STATUS_CLASSES[pay.status]}`}
                      >
                        {pay.status === "PENDING"
                          ? t("billing.statusPending")
                          : pay.status === "APPROVED"
                            ? t("billing.statusApproved")
                            : t("billing.statusRejected")}
                      </span>
                      {pay.receiptNumber ? (
                        <span className="font-mono text-[11px] font-bold text-muted-foreground">
                          {pay.receiptNumber}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <span dir="ltr" className="tabular-nums font-bold text-foreground">
                        {formatPKR(pay.amountPkr)}
                      </span>{" "}
                      · {pay.paymentMethod} · Ref:{" "}
                      <code className="rounded bg-secondary px-1 py-0.5 text-[11px]">
                        {pay.transactionRef}
                      </code>{" "}
                      · {formatShortDate(pay.createdAt)}
                    </p>
                    {pay.reviewNote ? (
                      <p className="text-[11px] font-semibold text-muted-foreground">
                        {pay.reviewNote}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {pay.proofUrl ? (
                      <a
                        href={pay.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-secondary px-2.5 text-xs font-bold text-foreground"
                      >
                        <ExternalLink className="size-3.5" />
                        <span>Proof</span>
                      </a>
                    ) : null}
                    {pay.status === "APPROVED" ? (
                      <button
                        type="button"
                        onClick={() => setReceiptPayment(pay)}
                        className="bento-pill bento-press inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-mint px-3 text-xs font-extrabold text-[#141413]"
                      >
                        <Printer className="size-3.5" />
                        <span>{t("billing.printReceipt")}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Upgrade / Renew Modal */}
      <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
        <DialogContent className="bento-card max-h-[90vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("billing.upgradeRenewBtn")} — {upgradePlan}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              <span dir="ltr" className="tabular-nums font-extrabold text-foreground">
                {formatPKR(selectedPrice)}
              </span>{" "}
              ({cycle === "YEARLY" ? t("billing.yearly") : t("billing.monthly")})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitProof} className="mt-2 space-y-4">
            {/* Receiving Payment Details */}
            <div className="space-y-2 rounded-2xl border-[1.5px] border-border bg-secondary/50 p-3.5 text-xs">
              <p className="font-display text-xs font-extrabold text-foreground">
                {t("billing.paymentAccounts")}
              </p>
              {hasAnyPaymentChannel ? (
                <div className="space-y-1.5">
                  {paymentInstructions.jazzcashNumber ? (
                    <div className="rounded-lg bg-card p-2">
                      <span className="font-extrabold">JazzCash:</span>{" "}
                      <span dir="ltr" className="font-mono font-bold">
                        {paymentInstructions.jazzcashNumber}
                      </span>
                      {paymentInstructions.jazzcashTitle
                        ? ` (${paymentInstructions.jazzcashTitle})`
                        : ""}
                    </div>
                  ) : null}
                  {paymentInstructions.easypaisaNumber ? (
                    <div className="rounded-lg bg-card p-2">
                      <span className="font-extrabold">EasyPaisa:</span>{" "}
                      <span dir="ltr" className="font-mono font-bold">
                        {paymentInstructions.easypaisaNumber}
                      </span>
                      {paymentInstructions.easypaisaTitle
                        ? ` (${paymentInstructions.easypaisaTitle})`
                        : ""}
                    </div>
                  ) : null}
                  {paymentInstructions.bankIban ? (
                    <div className="rounded-lg bg-card p-2">
                      <span className="font-extrabold">
                        {paymentInstructions.bankName || "Bank"}:
                      </span>{" "}
                      <span dir="ltr" className="font-mono font-bold">
                        {paymentInstructions.bankIban}
                      </span>
                      {paymentInstructions.bankTitle
                        ? ` (${paymentInstructions.bankTitle})`
                        : ""}
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Contact support{" "}
                  {paymentInstructions.supportWhatsapp
                    ? `(${paymentInstructions.supportWhatsapp})`
                    : ""}{" "}
                  for receiving account details.
                </p>
              )}
            </div>

            {submitErr ? (
              <div
                role="alert"
                className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
              >
                {submitErr}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pay-method"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("billing.methodLabel")}
                </label>
                <select
                  id="pay-method"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethod)
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                >
                  <option value="JAZZCASH">JazzCash</option>
                  <option value="EASYPAISA">EasyPaisa</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CASH">Cash / Other</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pay-ref"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("billing.tidLabel")}
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  required
                  minLength={3}
                  placeholder={t("billing.tidPlaceholder")}
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-mono text-foreground"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="pay-proof"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                {t("billing.proofScreenshot")}
              </label>
              <input
                id="pay-proof"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUpgradeOpen(false)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-xs font-extrabold text-white disabled:opacity-50"
              >
                <Upload className="size-3.5" />
                <span>
                  {submitting
                    ? t("billing.submitting")
                    : t("billing.submitPaymentBtn")}
                </span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Printable Subscription Receipt Dialog */}
      <Dialog
        open={Boolean(receiptPayment)}
        onOpenChange={(v) => {
          if (!v) setReceiptPayment(null);
        }}
      >
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          {receiptPayment ? (
            <div className="space-y-4">
              <DialogHeader className="text-start">
                <DialogTitle className="font-display text-lg font-extrabold text-foreground">
                  HisaabFlow — {t("billing.printReceipt")}
                </DialogTitle>
                <DialogDescription className="font-mono text-xs text-muted-foreground">
                  {receiptPayment.receiptNumber ?? receiptPayment.id}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 rounded-2xl border-[1.5px] border-border bg-background p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Account</span>
                  <strong className="text-foreground">{data.tenantName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Plan</span>
                  <strong className="text-foreground">
                    {receiptPayment.requestedPlan} ({receiptPayment.billingCycle})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <strong dir="ltr" className="tabular-nums text-foreground">
                    {formatPKR(receiptPayment.amountPkr)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Method / Ref</span>
                  <strong className="font-mono text-foreground">
                    {receiptPayment.paymentMethod} · {receiptPayment.transactionRef}
                  </strong>
                </div>
                {receiptPayment.periodStart && receiptPayment.periodEnd ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Valid Period</span>
                    <strong className="text-foreground">
                      {formatShortDate(receiptPayment.periodStart)} →{" "}
                      {formatShortDate(receiptPayment.periodEnd)}
                    </strong>
                  </div>
                ) : null}
              </div>

              <div className="print-hide flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReceiptPayment(null)}
                  className="min-h-10 cursor-pointer rounded-xl border border-border bg-secondary px-4 text-xs font-bold text-foreground"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-extrabold text-white"
                >
                  <Printer className="size-3.5" />
                  <span>{t("billing.printReceipt")}</span>
                </button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
