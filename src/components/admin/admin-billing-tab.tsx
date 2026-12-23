"use client";

import * as React from "react";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Landmark,
  Receipt,
  Save,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  MonetizationMode,
  SubscriptionPaymentStatus,
} from "@/generated/prisma/client";
import type {
  PlanConfigDTO,
  PlatformBillingConfigDTO,
  SubscriptionPaymentDTO,
} from "@/lib/billing-helpers";
import { formatPKR, formatShortDate } from "@/lib/ledger-types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PAYMENT_STATUS_STYLE: Record<SubscriptionPaymentStatus, string> = {
  PENDING: "bg-amber-pop text-[#141413]",
  APPROVED: "bg-mint text-[#141413]",
  REJECTED: "bg-coral text-white",
};

export function AdminBillingTab({
  onChanged,
  onBanner,
  onError,
}: {
  onChanged: () => void;
  onBanner: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [config, setConfig] = React.useState<PlatformBillingConfigDTO | null>(
    null
  );
  const [plans, setPlans] = React.useState<PlanConfigDTO[]>([]);
  const [payments, setPayments] = React.useState<SubscriptionPaymentDTO[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string>("PENDING");
  const [fetchTick, setFetchTick] = React.useState(0);
  const [loadedKey, setLoadedKey] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Payment review dialog
  const [reviewingPayment, setReviewingPayment] =
    React.useState<SubscriptionPaymentDTO | null>(null);
  const [reviewMode, setReviewMode] = React.useState<"APPROVE" | "REJECT">(
    "APPROVE"
  );
  const [reviewNote, setReviewNote] = React.useState("");
  const [reviewBusy, setReviewBusy] = React.useState(false);

  const fetchKey = `${statusFilter}:${fetchTick}`;
  const loading = loadedKey !== fetchKey;

  React.useEffect(() => {
    let cancelled = false;
    const qs = statusFilter ? `?status=${statusFilter}` : "";
    Promise.all([
      fetch("/api/v1/admin/plans", {
        credentials: "include",
        cache: "no-store",
      }).then((r) => r.json()),
      fetch(`/api/v1/admin/billing/payments${qs}`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => r.json()),
    ])
      .then(([plansRes, payRes]) => {
        if (cancelled) return;
        if (plansRes.data) {
          setConfig(plansRes.data.config as PlatformBillingConfigDTO);
          setPlans(plansRes.data.plans as PlanConfigDTO[]);
        }
        if (payRes.data) {
          setPayments(payRes.data as SubscriptionPaymentDTO[]);
        }
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        onError("Could not load billing configuration");
        setLoadedKey(fetchKey);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchKey, statusFilter, onError]);

  const handleSaveConfigAndPlans = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    onError("");
    try {
      const res = await fetch("/api/v1/admin/plans", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config, plans }),
      });
      const payload = (await res.json()) as {
        error?: { message: string } | null;
      };
      if (!res.ok) {
        onError(payload.error?.message ?? "Could not save billing settings");
        return;
      }
      onBanner(
        `Saved billing settings (Mode: ${
          config.monetizationMode === "FREE_LAUNCH"
            ? "Free Launch — All Unlocked"
            : "Freemium — Paid Gates Active"
        })`
      );
      onChanged();
      setFetchTick((n) => n + 1);
    } catch {
      onError("Network error saving billing settings");
    } finally {
      setSaving(false);
    }
  };

  const handleReviewPayment = async () => {
    if (!reviewingPayment) return;
    if (reviewMode === "REJECT" && reviewNote.trim().length < 3) {
      onError("Enter a clear rejection reason (at least 3 characters)");
      return;
    }

    setReviewBusy(true);
    onError("");
    try {
      const endpoint =
        reviewMode === "APPROVE"
          ? `/api/v1/admin/billing/payments/${reviewingPayment.id}/approve`
          : `/api/v1/admin/billing/payments/${reviewingPayment.id}/reject`;
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewNote: reviewNote.trim() || undefined,
        }),
      });
      const payload = (await res.json()) as {
        data?: { receiptNumber?: string | null };
        error?: { message: string } | null;
      };
      if (!res.ok) {
        onError(payload.error?.message ?? "Could not process payment");
        return;
      }
      onBanner(
        reviewMode === "APPROVE"
          ? `Approved ${reviewingPayment.tenantName} (${payload.data?.receiptNumber ?? "Activated"})`
          : `Rejected payment for ${reviewingPayment.tenantName}`
      );
      setReviewingPayment(null);
      setReviewNote("");
      onChanged();
      setFetchTick((n) => n + 1);
    } catch {
      onError("Network error processing payment");
    } finally {
      setReviewBusy(false);
    }
  };

  const updatePlanField = <K extends keyof PlanConfigDTO>(
    planCode: PlanConfigDTO["plan"],
    key: K,
    value: PlanConfigDTO[K]
  ) => {
    setPlans((prev) =>
      prev.map((p) => (p.plan === planCode ? { ...p, [key]: value } : p))
    );
  };

  if (loading && !config) {
    return <div className="h-48 animate-pulse rounded-2xl bg-secondary" />;
  }

  return (
    <div className="space-y-6">
      {/* Section 1: Manual Payment Proof Queue */}
      <section className="bento-card space-y-4 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-amber-pop text-[#141413]">
              <Receipt className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-foreground">
                Manual Payment Proofs Queue
              </h2>
              <p className="text-xs text-muted-foreground">
                Verify JazzCash, EasyPaisa, or Bank transfer receipts and
                activate subscriptions with 1 tap.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border-[1.5px] border-border bg-secondary p-1">
            {(["PENDING", "APPROVED", "REJECTED", ""] as const).map((st) => (
              <button
                key={st || "ALL"}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-9 cursor-pointer rounded-lg px-3 text-xs font-bold ${
                  statusFilter === st
                    ? "bg-card text-foreground shadow-[1px_1px_0px_var(--hf-shadow)]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {st || "ALL"}
              </button>
            ))}
          </div>
        </div>

        {payments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/40 bg-secondary/30 p-6 text-center text-xs font-semibold text-muted-foreground">
            No {statusFilter ? statusFilter.toLowerCase() : ""} subscription
            payments right now.
          </p>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-3 rounded-2xl border-[1.5px] border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-foreground">
                      {p.tenantName}
                    </span>
                    <span className="rounded-full border border-border bg-cobalt px-2 py-0.5 text-[10px] font-extrabold text-white">
                      {p.requestedPlan} · {p.billingCycle}
                    </span>
                    <span
                      className={`rounded-full border border-border px-2 py-0.5 text-[10px] font-extrabold ${PAYMENT_STATUS_STYLE[p.status]}`}
                    >
                      {p.status}
                    </span>
                    {p.receiptNumber ? (
                      <span className="font-mono text-[11px] font-bold text-muted-foreground">
                        {p.receiptNumber}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Owner: <strong className="text-foreground">{p.ownerName}</strong>{" "}
                    ({p.ownerContact}) ·{" "}
                    <span dir="ltr" className="tabular-nums font-bold text-foreground">
                      {formatPKR(p.amountPkr)}
                    </span>{" "}
                    via <strong>{p.paymentMethod}</strong> · Ref:{" "}
                    <code className="rounded bg-secondary px-1.5 py-0.5 text-[11px] font-bold text-foreground">
                      {p.transactionRef}
                    </code>
                  </p>

                  <p className="text-[11px] text-muted-foreground">
                    Submitted {formatShortDate(p.createdAt)}
                    {p.periodEnd
                      ? ` · Period ends ${formatShortDate(p.periodEnd)}`
                      : ""}
                    {p.reviewNote ? ` · Note: ${p.reviewNote}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {p.proofUrl ? (
                    <a
                      href={p.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="bento-pill bento-press inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-secondary px-3 text-xs font-bold text-foreground"
                    >
                      <ExternalLink className="size-3.5" />
                      <span>View Proof</span>
                    </a>
                  ) : null}

                  {p.status === "PENDING" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingPayment(p);
                          setReviewMode("APPROVE");
                          setReviewNote("");
                        }}
                        className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-mint px-3.5 text-xs font-extrabold text-[#141413]"
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingPayment(p);
                          setReviewMode("REJECT");
                          setReviewNote("");
                        }}
                        className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-coral px-3.5 text-xs font-extrabold text-white"
                      >
                        <XCircle className="size-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Master Monetization Toggle, Plan Configs & Payment Accounts */}
      {config ? (
        <form onSubmit={handleSaveConfigAndPlans} className="space-y-6">
          {/* Master Mode Switch */}
          <section className="bento-card space-y-4 bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint text-[#141413]">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-extrabold text-foreground">
                    Master Platform Monetization Mode
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Launch completely free with zero pricing friction, then flip
                    to Freemium whenever you are ready.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    mode: "FREE_LAUNCH" as MonetizationMode,
                    title: "Free Launch (All Unlocked)",
                    desc: "Zero paywalls, zero pricing cards on Register. Everyone gets full features while you grow.",
                  },
                  {
                    mode: "FREEMIUM" as MonetizationMode,
                    title: "Freemium (Paid Gates Active)",
                    desc: "Enforces Free tier limits & Pro feature flags. VIP Free / Comp accounts stay 100% unlocked at Rs. 0.",
                  },
                ] as const
              ).map((opt) => {
                const selected = config.monetizationMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() =>
                      setConfig((prev) =>
                        prev ? { ...prev, monetizationMode: opt.mode } : prev
                      )
                    }
                    className={`cursor-pointer rounded-2xl border-[1.5px] p-4 text-start transition-all ${
                      selected
                        ? "border-border bg-mint/35 shadow-[3px_3px_0px_var(--hf-shadow)]"
                        : "border-border/35 bg-background hover:border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-extrabold text-foreground">
                        {opt.title}
                      </span>
                      <span
                        className={`rounded-full border border-border px-2 py-0.5 text-[10px] font-extrabold ${
                          selected
                            ? "bg-[#141413] text-white"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {selected ? "ACTIVE" : "SELECT"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <div>
                <label
                  htmlFor="cfg-trial-days"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  New Account Trial (Days)
                </label>
                <input
                  id="cfg-trial-days"
                  type="number"
                  min={0}
                  max={90}
                  value={config.trialDays}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev
                        ? { ...prev, trialDays: Math.max(0, Number(e.target.value) || 0) }
                        : prev
                    )
                  }
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                />
              </div>
              <div>
                <label
                  htmlFor="cfg-grace-days"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Renewal Grace Period (Days)
                </label>
                <input
                  id="cfg-grace-days"
                  type="number"
                  min={0}
                  max={60}
                  value={config.graceDays}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev
                        ? { ...prev, graceDays: Math.max(0, Number(e.target.value) || 0) }
                        : prev
                    )
                  }
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                />
              </div>
            </div>
          </section>

          {/* Plan Tiers & Feature Flags */}
          <section className="bento-card space-y-4 bg-card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-cobalt text-white">
                <CreditCard className="size-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-extrabold text-foreground">
                  Plan Pricing, Limits & Feature Flags
                </h2>
                <p className="text-xs text-muted-foreground">
                  Edit PKR prices, workspace/member caps, and gated Pro features
                  live without redeploying.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.plan}
                  className="space-y-3 rounded-2xl border-[1.5px] border-border bg-background p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-extrabold text-foreground">
                      {p.plan}
                    </span>
                    {p.plan !== "FREE" ? (
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                        <input
                          type="checkbox"
                          checked={p.isActive}
                          onChange={(e) =>
                            updatePlanField(p.plan, "isActive", e.target.checked)
                          }
                          className="size-4 accent-cobalt"
                        />
                        <span>Active</span>
                      </label>
                    ) : (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        Always Free
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-muted-foreground">
                        Monthly (PKR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={Number(p.monthlyPricePkr)}
                        onChange={(e) =>
                          updatePlanField(p.plan, "monthlyPricePkr", e.target.value)
                        }
                        className="tabular-nums min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-muted-foreground">
                        Yearly (PKR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={Number(p.yearlyPricePkr)}
                        onChange={(e) =>
                          updatePlanField(p.plan, "yearlyPricePkr", e.target.value)
                        }
                        className="tabular-nums min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-muted-foreground">
                        Max Spaces
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={9999}
                        value={p.maxWorkspaces}
                        onChange={(e) =>
                          updatePlanField(
                            p.plan,
                            "maxWorkspaces",
                            Math.max(1, Number(e.target.value) || 1)
                          )
                        }
                        className="tabular-nums min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-muted-foreground">
                        Max Members
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={9999}
                        value={p.maxMembers}
                        onChange={(e) =>
                          updatePlanField(
                            p.plan,
                            "maxMembers",
                            Math.max(1, Number(e.target.value) || 1)
                          )
                        }
                        className="tabular-nums min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-border/15 pt-2.5">
                    <p className="text-[11px] font-extrabold text-muted-foreground">
                      Included Features
                    </p>
                    {(
                      [
                        {
                          key: "multiItemInvoices",
                          label: "Multi-Item Sales Invoices",
                        },
                        {
                          key: "agreementsAndFleet",
                          label: "Workers, Fleet & Partner Splits",
                        },
                        { key: "fullBackups", label: "Full JSON Backups" },
                        { key: "csvExport", label: "CSV Ledger Exports" },
                      ] as const
                    ).map((flag) => (
                      <label
                        key={flag.key}
                        className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-foreground"
                      >
                        <span>{flag.label}</span>
                        <input
                          type="checkbox"
                          checked={p.featureFlags[flag.key]}
                          onChange={(e) =>
                            updatePlanField(p.plan, "featureFlags", {
                              ...p.featureFlags,
                              [flag.key]: e.target.checked,
                            })
                          }
                          className="size-4 accent-cobalt"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Pakistan Payment Accounts */}
          <section className="bento-card space-y-4 bg-card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-secondary text-foreground">
                <Landmark className="size-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-extrabold text-foreground">
                  Receiving Payment Accounts (JazzCash / EasyPaisa / Bank)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Shown to customers inside the Upgrade / Renew drawer when
                  Freemium mode is active. Leave blank to hide a channel.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  JazzCash Account Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shaheen Aslam"
                  value={config.jazzcashTitle ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, jazzcashTitle: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  JazzCash Number
                </label>
                <input
                  type="text"
                  placeholder="0300-XXXXXXX"
                  value={config.jazzcashNumber ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, jazzcashNumber: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-mono text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  Support WhatsApp
                </label>
                <input
                  type="text"
                  placeholder="+92300XXXXXXX"
                  value={config.supportWhatsapp ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, supportWhatsapp: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-mono text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  EasyPaisa Account Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shaheen Aslam"
                  value={config.easypaisaTitle ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, easypaisaTitle: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  EasyPaisa Number
                </label>
                <input
                  type="text"
                  placeholder="0345-XXXXXXX"
                  value={config.easypaisaNumber ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, easypaisaNumber: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-mono text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  Bank Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Meezan Bank"
                  value={config.bankName ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, bankName: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-foreground">
                  Bank Account Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. HisaabFlow / Account Title"
                  value={config.bankTitle ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, bankTitle: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-foreground">
                  Bank IBAN / Account Number
                </label>
                <input
                  type="text"
                  placeholder="PK00MEZN000..."
                  value={config.bankIban ?? ""}
                  onChange={(e) =>
                    setConfig((p) => (p ? { ...p, bankIban: e.target.value } : p))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-mono text-foreground"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-6 text-xs font-extrabold text-white disabled:opacity-50"
              >
                <Save className="size-4" />
                <span>{saving ? "Saving..." : "Save Billing & Plans"}</span>
              </button>
            </div>
          </section>
        </form>
      ) : null}

      {/* Payment Approve/Reject Confirmation Dialog */}
      <Dialog
        open={Boolean(reviewingPayment)}
        onOpenChange={(v) => {
          if (!v) setReviewingPayment(null);
        }}
      >
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="flex items-center gap-2 font-display text-lg font-extrabold text-foreground">
              {reviewMode === "APPROVE" ? (
                <CheckCircle2 className="size-5 text-mint-strong" />
              ) : (
                <ShieldAlert className="size-5 text-coral" />
              )}
              <span>
                {reviewMode === "APPROVE"
                  ? "Approve Payment & Activate Plan"
                  : "Reject Payment Proof"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {reviewingPayment
                ? `${reviewingPayment.tenantName} · ${reviewingPayment.requestedPlan} (${reviewingPayment.billingCycle}) · ${formatPKR(reviewingPayment.amountPkr)} · Ref ${reviewingPayment.transactionRef}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="payment-review-note"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                {reviewMode === "APPROVE"
                  ? "Optional Note (visible on receipt)"
                  : "Rejection Reason (required)"}
              </label>
              <textarea
                id="payment-review-note"
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  reviewMode === "APPROVE"
                    ? "Verified via JazzCash SMS"
                    : "e.g. Reference ID not found or screenshot unclear"
                }
                className="w-full rounded-xl border-[1.5px] border-border bg-background p-3 text-xs text-foreground"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewingPayment(null)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => void handleReviewPayment()}
                className={`bento-pill bento-press min-h-11 cursor-pointer rounded-xl px-5 text-xs font-extrabold disabled:opacity-50 ${
                  reviewMode === "APPROVE"
                    ? "bg-mint text-[#141413]"
                    : "bg-coral text-white"
                }`}
              >
                {reviewBusy
                  ? "Processing..."
                  : reviewMode === "APPROVE"
                    ? "Confirm Approval"
                    : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
