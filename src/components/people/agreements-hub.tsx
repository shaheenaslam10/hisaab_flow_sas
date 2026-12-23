"use client";

import * as React from "react";
import Link from "next/link";
import {
  Briefcase,
  Check,
  ClipboardPlus,
  Handshake,
  Lock,
  Plus,
  Truck,
  Users,
} from "lucide-react";
import type {
  AgreementKind,
  AgreementRateType,
  SettlementCycle,
} from "@/generated/prisma/client";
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
  getAgreementKindLabel,
  getPartyTypeLabel,
  getRateTypeLabel,
  getSettlementCycleLabel,
  type I18nKey,
} from "@/lib/i18n";
import { WorkLogDialog } from "@/components/people/work-log-dialog";
import { SettlementDialog } from "@/components/people/settlement-dialog";
import {
  formatPKR,
  type PartyBalanceItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { AgreementSummaryItem } from "@/lib/agreement-types";
import type { AssetLeaseItem } from "@/lib/plan-types";
import type { TenantPlanUsageDTO } from "@/lib/plan-limits";
import type { UnitSummaryItem } from "@/lib/unit-types";

type AgreementFilter = "ALL" | "WORKERS" | "DRIVERS" | "PARTNERS";

const FILTER_CHIPS: Array<{ id: AgreementFilter; labelKey: I18nKey }> = [
  { id: "ALL", labelKey: "agr.filterAll" },
  { id: "WORKERS", labelKey: "agr.filterWorkers" },
  { id: "DRIVERS", labelKey: "agr.filterDrivers" },
  { id: "PARTNERS", labelKey: "agr.filterPartners" },
];

const KINDS: AgreementKind[] = [
  "IN_HOUSE_WORKER",
  "ON_DEMAND_TEAM",
  "ASSOCIATED_TEAM",
  "FLEET_DRIVER",
  "PARTNER_UNIT_SPLIT",
  "PARTNER_BRANCH_SPLIT",
];

const CYCLES: SettlementCycle[] = ["ON_DEMAND", "DAILY", "WEEKLY", "MONTHLY"];

const RATE_TYPES: AgreementRateType[] = [
  "PER_PIECE",
  "FIXED_DAILY",
  "FIXED_MONTHLY",
  "PERCENT_PROFIT",
  "HYBRID_RENT_PLUS_SPLIT",
];

function kindMatchesFilter(kind: AgreementKind, filter: AgreementFilter): boolean {
  if (filter === "ALL") return true;
  if (filter === "WORKERS") {
    return (
      kind === "IN_HOUSE_WORKER" ||
      kind === "ON_DEMAND_TEAM" ||
      kind === "ASSOCIATED_TEAM"
    );
  }
  if (filter === "DRIVERS") return kind === "FLEET_DRIVER";
  return kind === "PARTNER_UNIT_SPLIT" || kind === "PARTNER_BRANCH_SPLIT";
}

function kindBadgeColor(kind: AgreementKind): string {
  if (kind === "FLEET_DRIVER") return "bg-cobalt text-white";
  if (kind === "PARTNER_UNIT_SPLIT" || kind === "PARTNER_BRANCH_SPLIT") {
    return "bg-mint text-[#141413]";
  }
  return "bg-amber-pop text-[#141413]";
}

function NewAgreementDialog({
  open,
  onOpenChange,
  workspaceId,
  parties,
  vehicles,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  parties: PartyBalanceItem[];
  vehicles: AssetLeaseItem[];
  onCreated: () => void;
}) {
  const { locale, t } = useLanguage();
  const [partyId, setPartyId] = React.useState("");
  const [assetLeaseId, setAssetLeaseId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [scopeLabel, setScopeLabel] = React.useState("");
  const [kind, setKind] = React.useState<AgreementKind>("ASSOCIATED_TEAM");
  const [cycle, setCycle] = React.useState<SettlementCycle>("WEEKLY");
  const [rateType, setRateType] = React.useState<AgreementRateType>("PER_PIECE");
  const [hasKharchaAccount, setHasKharchaAccount] = React.useState(true);
  const [fixedAmount, setFixedAmount] = React.useState("");
  const [rentComponent, setRentComponent] = React.useState("");
  const [extraFixedComponent, setExtraFixedComponent] = React.useState("");
  const [profitSharePct, setProfitSharePct] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const isHybridRate = rateType === "HYBRID_RENT_PLUS_SPLIT";
  const combinedHybridFixed =
    (Number(rentComponent) || 0) + (Number(extraFixedComponent) || 0);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!partyId) {
      setErrorMsg("Select a party first");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/agreements`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyId,
          assetLeaseId: kind === "FLEET_DRIVER" && assetLeaseId ? assetLeaseId : null,
          title: title.trim(),
          scopeLabel: scopeLabel.trim() || null,
          kind,
          settlementCycle: cycle,
          hasKharchaAccount,
          rateType,
          fixedAmount: isHybridRate ? null : fixedAmount.trim() || null,
          rentComponent: isHybridRate ? rentComponent.trim() || null : null,
          extraFixedComponent: isHybridRate
            ? extraFixedComponent.trim() || null
            : null,
          profitSharePct: profitSharePct.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create agreement");
        return;
      }
      setTitle("");
      setScopeLabel("");
      setAssetLeaseId("");
      setFixedAmount("");
      setRentComponent("");
      setExtraFixedComponent("");
      setProfitSharePct("");
      setNotes("");
      onCreated();
      onOpenChange(false);
    } catch {
      setErrorMsg("Network error creating agreement");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-h-[90vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {t("agr.newBtn")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("agr.newDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div>
            <label
              htmlFor="agr-party"
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              {t("agr.partyLabel")}
            </label>
            <select
              id="agr-party"
              value={partyId}
              onChange={(e) => setPartyId(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              required
            >
              <option value="">{t("agr.selectParty")}</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({getPartyTypeLabel(locale, p.type)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="agr-title"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("agr.titleLabel")}
              </label>
              <input
                id="agr-title"
                type="text"
                placeholder={t("agr.titlePlaceholder")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                required
              />
            </div>

            <div>
              <label
                htmlFor="agr-scope"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("agr.scopeLabel")}
              </label>
              <input
                id="agr-scope"
                type="text"
                placeholder={t("agr.scopePlaceholder")}
                value={scopeLabel}
                onChange={(e) => setScopeLabel(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="agr-kind"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("agr.modeLabel")}
              </label>
              <select
                id="agr-kind"
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as AgreementKind;
                  setKind(next);
                  setHasKharchaAccount(
                    next === "IN_HOUSE_WORKER" || next === "ASSOCIATED_TEAM"
                  );
                }}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {getAgreementKindLabel(locale, k)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="agr-cycle"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("agr.cycleLabel")}
              </label>
              <select
                id="agr-cycle"
                value={cycle}
                onChange={(e) => setCycle(e.target.value as SettlementCycle)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                {CYCLES.map((c) => (
                  <option key={c} value={c}>
                    {getSettlementCycleLabel(locale, c)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {kind === "FLEET_DRIVER" ? (
            <div>
              <label
                htmlFor="agr-vehicle"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("veh.linkVehicleLabel")}
              </label>
              <select
                id="agr-vehicle"
                value={assetLeaseId}
                onChange={(e) => {
                  const vId = e.target.value;
                  setAssetLeaseId(vId);
                  const veh = vehicles.find((v) => v.id === vId);
                  if (veh && !scopeLabel.trim()) {
                    setScopeLabel(veh.name);
                  }
                }}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                <option value="">{t("veh.noVehicleOpt")}</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="agr-rate"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("agr.rateLabel")}
              </label>
              <select
                id="agr-rate"
                value={rateType}
                onChange={(e) => setRateType(e.target.value as AgreementRateType)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-2.5 text-xs font-semibold text-foreground"
              >
                {RATE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {getRateTypeLabel(locale, rt)}
                  </option>
                ))}
              </select>
            </div>

            {!isHybridRate ? (
              <div>
                <label
                  htmlFor="agr-fixed"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  {t("agr.fixedBase")}
                </label>
                <input
                  id="agr-fixed"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  placeholder={t("common.optional")}
                  value={fixedAmount}
                  onChange={(e) => setFixedAmount(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                />
              </div>
            ) : null}

            <div className={isHybridRate ? "sm:col-span-2" : ""}>
              <label
                htmlFor="agr-pct"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("agr.profitSplitPct")}
              </label>
              <input
                id="agr-pct"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max="100"
                placeholder="50"
                value={profitSharePct}
                onChange={(e) => setProfitSharePct(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
              />
            </div>
          </div>

          {isHybridRate ? (
            <div className="space-y-2.5 rounded-2xl border-[1.5px] border-border/35 bg-mint/20 p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="agr-rent-comp"
                    className="mb-1 block text-xs font-bold text-foreground"
                  >
                    {t("agr.rentComponentLabel")}
                  </label>
                  <input
                    id="agr-rent-comp"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder="45000"
                    value={rentComponent}
                    onChange={(e) => setRentComponent(e.target.value)}
                    className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                  />
                </div>
                <div>
                  <label
                    htmlFor="agr-extra-comp"
                    className="mb-1 block text-xs font-bold text-foreground"
                  >
                    {t("agr.extraFixedLabel")}
                  </label>
                  <input
                    id="agr-extra-comp"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder="20000"
                    value={extraFixedComponent}
                    onChange={(e) => setExtraFixedComponent(e.target.value)}
                    className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                  />
                </div>
              </div>
              {combinedHybridFixed > 0 ? (
                <p className="text-xs font-bold text-foreground">
                  {t("agr.combinedFixedHint")}:{" "}
                  <span dir="ltr" className="tabular-nums font-display">
                    {formatPKR(combinedHybridFixed)}
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}

          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border-[1.5px] border-border bg-secondary/60 px-3.5 py-2">
            <div>
              <span className="block text-xs font-bold text-foreground">
                {t("agr.enableKharchaTitle")}
              </span>
              <span className="block text-[11px] text-muted-foreground">
                {t("agr.enableKharchaDesc")}
              </span>
            </div>
            <input
              type="checkbox"
              checked={hasKharchaAccount}
              onChange={(e) => setHasKharchaAccount(e.target.checked)}
              className="size-5 accent-[#3B5BFF]"
            />
          </label>

          <input
            type="text"
            placeholder={t("agr.termsPlaceholder")}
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
              onClick={() => onOpenChange(false)}
              className="bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white"
            >
              <Check className="size-4" />
              <span>
                {submitting ? t("common.saving") : t("agr.createBtn")}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AgreementsHub() {
  const { activeWorkspace, dataRevision, bumpDataRevision } = useWorkspace();
  const { locale, t } = useLanguage();
  const [filter, setFilter] = React.useState<AgreementFilter>("ALL");
  const [agreements, setAgreements] = React.useState<AgreementSummaryItem[]>([]);
  const [parties, setParties] = React.useState<PartyBalanceItem[]>([]);
  const [wallets, setWallets] = React.useState<WalletBalanceItem[]>([]);
  const [units, setUnits] = React.useState<UnitSummaryItem[]>([]);
  const [vehicles, setVehicles] = React.useState<AssetLeaseItem[]>([]);
  const [canManage, setCanManage] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [newOpen, setNewOpen] = React.useState(false);
  const [agreementsLocked, setAgreementsLocked] = React.useState(false);
  const [logAgreementId, setLogAgreementId] = React.useState<string | null>(null);
  const [settleAgreementId, setSettleAgreementId] = React.useState<
    string | null
  >(null);

  const workspaceId = activeWorkspace?.id ?? null;
  const fetchKey = workspaceId ? `${workspaceId}:${dataRevision}` : null;

  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    fetch(`/api/v1/workspaces/${workspaceId}/plan-usage`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((payload: { data?: TenantPlanUsageDTO | null }) => {
        if (cancelled) return;
        const u = payload.data;
        setAgreementsLocked(
          Boolean(
            u &&
              u.monetizationMode === "FREEMIUM" &&
              !u.featureFlags.agreementsAndFleet
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId, dataRevision]);

  React.useEffect(() => {
    if (!workspaceId || !fetchKey) return;
    let cancelled = false;

    Promise.all([
      fetch(`/api/v1/workspaces/${workspaceId}/agreements`, {
        credentials: "include",
        cache: "no-store",
      }).then(async (r) => ({ ok: r.ok, body: await r.json() })),
      fetch(`/api/v1/workspaces/${workspaceId}/parties`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/wallets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/units`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/assets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([agrRes, pRes, wRes, uRes, aRes]) => {
        if (cancelled) return;
        if (!agrRes.ok || !agrRes.body.data) {
          setErrorMsg(agrRes.body.error?.message ?? "Could not load agreements");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setAgreements(agrRes.body.data as AgreementSummaryItem[]);
        setCanManage(Boolean(agrRes.body.meta?.canManageAgreements));
        setParties((pRes.data ?? []) as PartyBalanceItem[]);
        setWallets((wRes.data ?? []) as WalletBalanceItem[]);
        setUnits((uRes.data ?? []) as UnitSummaryItem[]);
        const allAssets = (aRes.data ?? []) as AssetLeaseItem[];
        setVehicles(allAssets.filter((a) => a.assetType === "VEHICLE" && a.isActive));
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading agreements");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey && agreements.length === 0;

  if (!activeWorkspace) return null;

  const filtered = agreements.filter((a) => kindMatchesFilter(a.kind, filter));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`bento-press min-h-10 cursor-pointer rounded-full border-[1.5px] px-3.5 text-xs font-bold ${
                filter === chip.id
                  ? "bento-pill border-border bg-mint text-[#141413]"
                  : "border-border/30 bg-secondary text-foreground"
              }`}
            >
              {t(chip.labelKey)}
            </button>
          ))}
        </div>

        {canManage ? (
          agreementsLocked ? (
            <Link
              href="/settings?tab=billing"
              className="bento-pill bento-press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-pop/85 px-4 text-xs font-extrabold text-[#141413]"
            >
              <Lock className="size-3.5" />
              <span>{t("agr.newBtn")}</span>
              <span className="rounded-full border border-[#141413]/40 bg-white px-2 py-0.5 text-[10px] font-extrabold">
                {t("billing.proBadge")}
              </span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-bold text-white hover:bg-cobalt/90"
            >
              <Plus className="size-4" />
              <span>{t("agr.newBtn")}</span>
            </button>
          )
        ) : null}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-2xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-sm font-semibold text-coral-strong dark:text-coral"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-44 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      ) : filtered.length === 0 ? (
        <section className="bento-card p-8 text-center">
          <Briefcase className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-2 font-display text-base font-bold text-foreground">
            {t("agr.emptyTitle")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("agr.emptyDesc")}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((agr) => {
            const liveBal = Number(agr.livePartyBalance);

            return (
              <article
                key={agr.id}
                className="bento-card flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[11px] font-bold ${kindBadgeColor(
                        agr.kind
                      )}`}
                    >
                      {agr.kind === "FLEET_DRIVER" ? (
                        <Truck className="size-3" />
                      ) : (
                        <Users className="size-3" />
                      )}
                      <span>{getAgreementKindLabel(locale, agr.kind)}</span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                        {getSettlementCycleLabel(locale, agr.settlementCycle)}
                      </span>
                      {agr.hasKharchaAccount ? (
                        <span className="rounded-full border border-border bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-[#141413]">
                          {t("agr.kharchaBadge")}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <h3 className="mt-2.5 font-display text-lg font-extrabold text-foreground">
                    {agr.partyName}
                  </h3>
                  <p className="text-xs font-semibold text-muted-foreground">
                    {agr.title}
                    {agr.scopeLabel ? ` — ${agr.scopeLabel}` : ""}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg bg-secondary px-2.5 py-1 font-semibold text-foreground">
                      {getRateTypeLabel(locale, agr.rateType)}
                      {agr.rentComponent || agr.extraFixedComponent ? (
                        <>
                          {" "}
                          (
                          {agr.rentComponent ? (
                            <>
                              {t("agr.rentShort")}{" "}
                              <span dir="ltr">{formatPKR(agr.rentComponent)}</span>
                            </>
                          ) : null}
                          {agr.rentComponent && agr.extraFixedComponent ? " + " : null}
                          {agr.extraFixedComponent ? (
                            <>
                              {t("agr.extraShort")}{" "}
                              <span dir="ltr">
                                {formatPKR(agr.extraFixedComponent)}
                              </span>
                            </>
                          ) : null}
                          )
                        </>
                      ) : agr.fixedAmount ? (
                        <>
                          {" "}
                          (<span dir="ltr">{formatPKR(agr.fixedAmount)}</span>)
                        </>
                      ) : null}
                      {agr.profitSharePct
                        ? ` · ${Number(agr.profitSharePct)}%`
                        : ""}
                    </span>
                    {agr.assetLeaseName ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-border/40 bg-cobalt/10 px-2.5 py-1 font-bold text-cobalt">
                        <Truck className="size-3" />
                        <span>{agr.assetLeaseName}</span>
                      </span>
                    ) : null}
                    {agr.unsettledApprovedCount > 0 ? (
                      <span className="tabular-nums rounded-lg border border-border bg-mint/40 px-2.5 py-1 font-bold text-foreground">
                        {agr.unsettledApprovedCount} {t("agr.approvedLogsBadge")}{" "}
                        (<span dir="ltr">{formatPKR(agr.unsettledApprovedTotal)}</span>)
                      </span>
                    ) : null}
                    {agr.pendingCount > 0 ? (
                      <span className="tabular-nums rounded-lg border border-border bg-amber-soft px-2.5 py-1 font-bold text-[#141413]">
                        {agr.pendingCount} {t("agr.pendingBadge")}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 space-y-3 border-t border-border/15 pt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">
                      {t("agr.liveNetBalance")}
                    </span>
                    <span
                      className={`tabular-nums font-display text-sm font-extrabold ${
                        liveBal < 0
                          ? "text-coral-strong dark:text-coral"
                          : liveBal > 0
                            ? "text-mint-strong"
                            : "text-muted-foreground"
                      }`}
                    >
                      {liveBal < 0 ? (
                        <>
                          {t("agr.shopOwes")}{" "}
                          <span dir="ltr">{formatPKR(Math.abs(liveBal))}</span>
                        </>
                      ) : liveBal > 0 ? (
                        <>
                          {t("agr.owesShop")}{" "}
                          <span dir="ltr">{formatPKR(liveBal)}</span>
                        </>
                      ) : (
                        `${t("common.settled")} (Rs. 0)`
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLogAgreementId(agr.id)}
                      className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-card px-3 text-xs font-bold text-foreground hover:bg-secondary"
                    >
                      <ClipboardPlus className="size-4 text-cobalt" />
                      <span>{t("agr.logWorkTrip")}</span>
                    </button>

                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => setSettleAgreementId(agr.id)}
                        className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-mint px-3 text-xs font-bold text-[#141413] hover:bg-mint/90"
                      >
                        <Handshake className="size-4" />
                        <span>{t("dash.settleNow")}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <NewAgreementDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        workspaceId={activeWorkspace.id}
        parties={parties}
        vehicles={vehicles}
        onCreated={bumpDataRevision}
      />

      {logAgreementId ? (
        <WorkLogDialog
          key={`wl-${logAgreementId}`}
          open={Boolean(logAgreementId)}
          onOpenChange={(open) => {
            if (!open) setLogAgreementId(null);
          }}
          workspaceId={activeWorkspace.id}
          agreements={agreements}
          initialAgreementId={logAgreementId}
          units={units}
          canApprove={canManage}
          onCreated={bumpDataRevision}
        />
      ) : null}

      <SettlementDialog
        agreementId={settleAgreementId}
        workspaceId={activeWorkspace.id}
        wallets={wallets}
        onClose={() => setSettleAgreementId(null)}
        onSettled={bumpDataRevision}
      />
    </div>
  );
}
