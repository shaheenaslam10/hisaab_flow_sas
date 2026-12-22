"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  AlarmClock,
  Building2,
  CalendarClock,
  Check,
  Clock3,
  Pencil,
  Plus,
  Sunrise,
  Truck,
  Wrench,
} from "lucide-react";
import type {
  AssetType,
  ScheduleCadence,
  ScheduleKind,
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
import { getAssetTypeLabel, getScheduleCadenceLabel } from "@/lib/i18n";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";
import { AssetDetailSheet } from "@/components/plan/asset-detail-sheet";
import { MonthlyBudgetsSection } from "@/components/plan/monthly-budgets-section";
import { MorningDigestDialog } from "@/components/dashboard/morning-digest-dialog";
import {
  formatPKR,
  type CategoryItem,
  type PartyBalanceItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { AssetLeaseItem, ScheduleItem } from "@/lib/plan-types";

const CADENCES: ScheduleCadence[] = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
  "CUSTOM_DAYS",
];

const ASSET_TYPES: AssetType[] = [
  "SHOP_LEASE",
  "VEHICLE",
  "PROPERTY",
  "EQUIPMENT",
];

function ScheduleCard({
  schedule,
  canManage,
  onConfirm,
  onSnooze,
}: {
  schedule: ScheduleItem;
  canManage: boolean;
  onConfirm: (id: string, amount?: string) => Promise<void>;
  onSnooze: (id: string, action: "SNOOZE_1D" | "SKIP_CYCLE") => Promise<void>;
}) {
  const { locale, t } = useLanguage();
  const [editing, setEditing] = React.useState(false);
  const [draftAmount, setDraftAmount] = React.useState(schedule.estimatedAmount);
  const [busy, setBusy] = React.useState(false);

  const handleConfirm = async (edited?: string) => {
    setBusy(true);
    try {
      await onConfirm(schedule.id, edited);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSnooze = async (action: "SNOOZE_1D" | "SKIP_CYCLE") => {
    setBusy(true);
    try {
      await onSnooze(schedule.id, action);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className={`bento-card p-4 sm:p-5 ${
        schedule.isOverdue
          ? "bg-coral/8 dark:bg-coral/12"
          : schedule.isDue
            ? "bg-amber-soft/35 dark:bg-amber-soft/20"
            : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[10px] font-bold text-foreground">
              {getScheduleCadenceLabel(locale, schedule.cadence)}
            </span>
            {schedule.isOverdue ? (
              <span className="rounded-full border border-border bg-coral px-2.5 py-0.5 text-[10px] font-bold text-white">
                {t("plan.overduePrefix")} {schedule.overdueDays}
                {t("plan.daysShort")}
              </span>
            ) : schedule.isDue ? (
              <span className="rounded-full border border-border bg-amber-pop px-2.5 py-0.5 text-[10px] font-bold text-[#141413]">
                {t("plan.dueNow")}
              </span>
            ) : schedule.isSnoozed ? (
              <span className="rounded-full border border-border/40 bg-secondary px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                {t("plan.snoozed")}
              </span>
            ) : null}
          </div>

          <h3 className="mt-1.5 font-display text-base font-extrabold text-foreground">
            {schedule.title}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {schedule.defaultWalletName
              ? schedule.kind === "TRANSFER" && schedule.toWalletName
                ? `${schedule.defaultWalletName} -> ${schedule.toWalletName}`
                : `${t("qa.walletLabel")}: ${schedule.defaultWalletName}`
              : t("plan.defaultWallet")}{" "}
            — {t("plan.nextPrefix")}{" "}
            {new Intl.DateTimeFormat(locale === "ur" ? "ur-PK" : "en-US", {
              month: "short",
              day: "numeric",
            }).format(new Date(schedule.nextDueAt))}
          </p>
        </div>

        <span
          dir="ltr"
          className="tabular-nums font-display text-lg font-extrabold text-foreground"
        >
          {formatPKR(schedule.estimatedAmount)}
        </span>
      </div>

      {canManage ? (
        <div className="mt-3.5 border-t border-border/15 pt-3">
          {editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                value={draftAmount}
                onChange={(e) => setDraftAmount(e.target.value)}
                className="tabular-nums min-h-11 w-32 rounded-xl border-[1.5px] border-border bg-card px-3 font-display text-sm font-bold text-foreground"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm(draftAmount)}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl bg-mint px-3.5 text-xs font-bold text-[#141413]"
              >
                <Check className="size-4" />
                <span>{t("plan.saveAndPost")}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-11 cursor-pointer px-2 text-xs font-semibold text-muted-foreground"
              >
                {t("common.cancel")}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-mint px-3.5 text-xs font-bold text-[#141413] hover:bg-mint/90 disabled:opacity-60"
              >
                <Check className="size-4" />
                <span className="tabular-nums">
                  {t("plan.confirmPrefix")}{" "}
                  <span dir="ltr">{formatPKR(schedule.estimatedAmount)}</span>
                </span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDraftAmount(schedule.estimatedAmount);
                  setEditing(true);
                }}
                className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-secondary"
              >
                <Pencil className="size-3.5" />
                <span>{t("common.edit")}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSnooze("SNOOZE_1D")}
                className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border border-border/40 bg-secondary px-3 text-xs font-semibold text-foreground hover:bg-secondary/80"
              >
                <AlarmClock className="size-3.5" />
                <span>{t("plan.snooze1d")}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSnooze("SKIP_CYCLE")}
                className="min-h-11 cursor-pointer rounded-xl px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                {t("common.skip")}
              </button>
            </div>
          )}
        </div>
      ) : null}
    </article>
  );
}

export function PlanHub() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "assets" ? "assets" : "schedules";
  const initialAsset = searchParams.get("asset");

  const { activeWorkspace, dataRevision, bumpDataRevision } = useWorkspace();
  const [activeTab, setActiveTab] = React.useState<"schedules" | "assets">(
    initialTab
  );
  const [schedules, setSchedules] = React.useState<ScheduleItem[]>([]);
  const [assets, setAssets] = React.useState<AssetLeaseItem[]>([]);
  const [wallets, setWallets] = React.useState<WalletBalanceItem[]>([]);
  const [parties, setParties] = React.useState<PartyBalanceItem[]>([]);
  const [categories, setCategories] = React.useState<CategoryItem[]>([]);
  const [canManage, setCanManage] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [newScheduleOpen, setNewScheduleOpen] = React.useState(false);
  const [newAssetOpen, setNewAssetOpen] = React.useState(false);
  const [digestOpen, setDigestOpen] = React.useState(false);
  const { locale, t } = useLanguage();
  const [selectedAssetId, setSelectedAssetId] = React.useState<string | null>(
    initialAsset
  );

  // New Schedule Form
  const [sTitle, setSTitle] = React.useState("");
  const [sKind, setSKind] = React.useState<ScheduleKind>("EXPENSE");
  const [sCadence, setSCadence] = React.useState<ScheduleCadence>("WEEKLY");
  const [sIntervalDays, setSIntervalDays] = React.useState("10");
  const [sAmount, setSAmount] = React.useState("");
  const [sWalletId, setSWalletId] = React.useState("");
  const [sToWalletId, setSToWalletId] = React.useState("");
  const [sCategoryId, setSCategoryId] = React.useState("");

  // New Asset Form
  const [aName, setAName] = React.useState("");
  const [aType, setAType] = React.useState<AssetType>("SHOP_LEASE");
  const [aDepositLabel, setADepositLabel] = React.useState("Pagri");
  const [aDepositAmount, setADepositAmount] = React.useState("");
  const [aMonthlyRent, setAMonthlyRent] = React.useState("");
  const [aMaintMonths, setAMaintMonths] = React.useState("18");
  const [aCreateRentSch, setACreateRentSch] = React.useState(true);
  const [aNotes, setANotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const workspaceId = activeWorkspace?.id ?? null;
  const fetchKey = workspaceId ? `${workspaceId}:${dataRevision}` : null;

  React.useEffect(() => {
    if (!workspaceId || !fetchKey) return;
    let cancelled = false;

    Promise.all([
      fetch(`/api/v1/workspaces/${workspaceId}/schedules`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [], meta: {} })),
      fetch(`/api/v1/workspaces/${workspaceId}/assets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [], meta: {} })),
      fetch(`/api/v1/workspaces/${workspaceId}/wallets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/parties`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/categories`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([sRes, aRes, wRes, pRes, cRes]) => {
        if (cancelled) return;
        setSchedules((sRes.data ?? []) as ScheduleItem[]);
        setAssets((aRes.data ?? []) as AssetLeaseItem[]);
        setWallets((wRes.data ?? []) as WalletBalanceItem[]);
        setParties((pRes.data ?? []) as PartyBalanceItem[]);
        setCategories((cRes.data ?? []) as CategoryItem[]);
        setCanManage(Boolean(sRes.meta?.canManageSchedules));
        setErrorMsg(null);
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading schedules and assets");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey && schedules.length === 0 && assets.length === 0;

  if (!activeWorkspace) return null;

  const handleConfirmSchedule = async (id: string, editedAmount?: string) => {
    setErrorMsg(null);
    const res = await fetch(
      `/api/v1/workspaces/${activeWorkspace.id}/schedules/${id}/confirm`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editedAmount ? { actualAmount: editedAmount } : {}
        ),
      }
    );
    const payload = (await res.json()) as { error: { message: string } | null };
    if (!res.ok) {
      setErrorMsg(payload.error?.message ?? "Could not confirm schedule");
      return;
    }
    bumpDataRevision();
  };

  const handleSnoozeSchedule = async (
    id: string,
    action: "SNOOZE_1D" | "SKIP_CYCLE"
  ) => {
    setErrorMsg(null);
    const res = await fetch(
      `/api/v1/workspaces/${activeWorkspace.id}/schedules/${id}/snooze`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      }
    );
    if (res.ok) bumpDataRevision();
  };

  const handleCreateSchedule = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/schedules`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: sTitle.trim(),
            kind: sKind,
            cadence: sCadence,
            intervalDays:
              sCadence === "CUSTOM_DAYS" ? Number(sIntervalDays) || 7 : null,
            estimatedAmount: sAmount,
            isFlexibleEstimate: true,
            defaultWalletId: sWalletId || wallets[0]?.id || null,
            toWalletId: sKind === "TRANSFER" ? sToWalletId || null : null,
            defaultCategoryId: sCategoryId || null,
          }),
        }
      );
      const payload = (await res.json()) as { error: { message: string } | null };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create schedule");
        return;
      }
      setSTitle("");
      setSAmount("");
      setNewScheduleOpen(false);
      bumpDataRevision();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAsset = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const maintMonthsNum = Number(aMaintMonths) || null;
      const nextMaint = maintMonthsNum
        ? new Date(Date.now() + maintMonthsNum * 30 * 24 * 60 * 60 * 1000).toISOString()
        : null;

      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/assets`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: aName.trim(),
            assetType: aType,
            depositLabel: aDepositLabel.trim() || null,
            depositAmount: aDepositAmount || "0",
            monthlyRent: aMonthlyRent.trim() || null,
            maintenanceCycleMonths: maintMonthsNum,
            nextMaintenanceDueAt: nextMaint,
            notes: aNotes.trim() || null,
            createMonthlyRentSchedule: Boolean(
              aCreateRentSch && aMonthlyRent.trim()
            ),
            defaultRentWalletId: wallets[0]?.id ?? null,
          }),
        }
      );
      const payload = (await res.json()) as { error: { message: string } | null };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create asset");
        return;
      }
      setAName("");
      setADepositAmount("");
      setAMonthlyRent("");
      setANotes("");
      setNewAssetOpen(false);
      bumpDataRevision();
    } finally {
      setSubmitting(false);
    }
  };

  const dueSchedules = schedules.filter((s) => s.isDue);
  const upcomingSchedules = schedules.filter((s) => !s.isDue);
  const profile = getWorkspaceUiProfile(activeWorkspace);
  const showSchedulesTab = profile.modules.schedules;
  const showAssetsTab = profile.modules.assets;
  const effectiveTab: "schedules" | "assets" =
    activeTab === "assets" && !showAssetsTab
      ? "schedules"
      : activeTab === "schedules" && !showSchedulesTab && showAssetsTab
        ? "assets"
        : activeTab;

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t(profile.planLabelKey)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeWorkspace.name} —{" "}
            {profile.hideGiveKharcha ? t("plan.subtitleHome") : t("plan.subtitle")}
          </p>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setDigestOpen(true)}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-soft px-3.5 font-display text-xs font-extrabold text-[#141413]"
            >
              <Sunrise className="size-4 text-amber-pop" />
              <span>{t("dash.morningDigest")}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                effectiveTab === "schedules"
                  ? setNewScheduleOpen(true)
                  : setNewAssetOpen(true)
              }
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 font-display text-sm font-bold text-white hover:bg-cobalt/90"
            >
              <Plus className="size-4" />
              <span>
                {effectiveTab === "schedules"
                  ? t("plan.newScheduleBtn")
                  : t("plan.newAssetBtn")}
              </span>
            </button>
          </div>
        ) : null}
      </section>

      {/* Adaptive Tab Switcher */}
      <div
        role="tablist"
        aria-label="Plan views"
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border-[1.5px] border-border bg-card p-1.5 shadow-[2px_2px_0px_var(--hf-shadow)]"
      >
        {showSchedulesTab ? (
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === "schedules"}
            onClick={() => setActiveTab("schedules")}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-display text-sm font-bold ${
              effectiveTab === "schedules"
                ? "border-[1.5px] border-border bg-mint text-[#141413]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <CalendarClock className="size-4" />
            <span>{t("plan.tabSchedules")}</span>
          </button>
        ) : null}

        {showAssetsTab ? (
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === "assets"}
            onClick={() => setActiveTab("assets")}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-display text-sm font-bold ${
              effectiveTab === "assets"
                ? "border-[1.5px] border-border bg-mint text-[#141413]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Building2 className="size-4" />
            <span>
              {profile.hideGiveKharcha
                ? t("plan.tabAssetsHome")
                : t("plan.tabAssets")}
            </span>
          </button>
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
          <div className="h-40 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-40 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      ) : effectiveTab === "schedules" ? (
        <div className="space-y-6">
          <MonthlyBudgetsSection />

          {dueSchedules.length > 0 ? (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 font-display text-base font-extrabold text-foreground">
                <Clock3 className="size-4 text-coral" />
                <span>
                  {t("plan.dueOverdue")} ({dueSchedules.length})
                </span>
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {dueSchedules.map((s) => (
                  <ScheduleCard
                    key={s.id}
                    schedule={s}
                    canManage={canManage}
                    onConfirm={handleConfirmSchedule}
                    onSnooze={handleSnoozeSchedule}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-3">
            <h2 className="font-display text-base font-extrabold text-foreground">
              {t("plan.upcoming")} ({upcomingSchedules.length})
            </h2>
            {upcomingSchedules.length === 0 && dueSchedules.length === 0 ? (
              <div className="bento-card p-8 text-center">
                <CalendarClock className="mx-auto size-8 text-muted-foreground" />
                <p className="mt-2 font-display text-base font-bold text-foreground">
                  {t("plan.emptySchedulesTitle")}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("plan.emptySchedulesDesc")}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {upcomingSchedules.map((s) => (
                  <ScheduleCard
                    key={s.id}
                    schedule={s}
                    canManage={canManage}
                    onConfirm={handleConfirmSchedule}
                    onSnooze={handleSnoozeSchedule}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {assets.length === 0 ? (
            <div className="bento-card p-8 text-center md:col-span-2">
              <Building2 className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 font-display text-base font-bold text-foreground">
                {t("plan.emptyAssetsTitle")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("plan.emptyAssetsDesc")}
              </p>
            </div>
          ) : (
            assets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => setSelectedAssetId(asset.id)}
                className="bento-card bento-press flex cursor-pointer flex-col justify-between p-5 text-start hover:bg-secondary/35"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-mint px-2.5 py-0.5 text-[11px] font-bold text-[#141413]">
                      {asset.assetType === "VEHICLE" ? (
                        <Truck className="size-3" />
                      ) : (
                        <Building2 className="size-3" />
                      )}
                      <span>{getAssetTypeLabel(locale, asset.assetType)}</span>
                    </span>
                    {asset.isMaintenanceDueSoon ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-coral px-2.5 py-0.5 text-[10px] font-bold text-white">
                        <Wrench className="size-3" />
                        <span>{t("plan.upkeepDue")}</span>
                      </span>
                    ) : null}
                  </div>

                  <h3 className="mt-2.5 font-display text-lg font-extrabold text-foreground">
                    {asset.name}
                  </h3>
                  {asset.assignedPartyName ? (
                    <p className="text-xs font-semibold text-muted-foreground">
                      {t("plan.assignedTo")} {asset.assignedPartyName}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    {Number(asset.depositAmount) > 0 ? (
                      <span className="tabular-nums rounded-lg border border-border bg-amber-soft px-2.5 py-1 font-bold text-[#141413]">
                        {asset.depositLabel ?? t("plan.depositFallback")}:{" "}
                        <span dir="ltr">{formatPKR(asset.depositAmount)}</span>
                      </span>
                    ) : null}
                    {asset.monthlyRent ? (
                      <span className="tabular-nums rounded-lg bg-secondary px-2.5 py-1 font-semibold text-foreground">
                        {t("plan.rentPrefix")}{" "}
                        <span dir="ltr">{formatPKR(asset.monthlyRent)}</span>
                        {t("plan.perMonth")}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border/15 pt-3 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {asset.eventCount} {t("plan.eventsSuffix")} (
                    <span dir="ltr">{formatPKR(asset.totalUpkeepSpent)}</span>)
                  </span>
                  <span className="font-bold text-cobalt">
                    {t("plan.openTimeline")}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* New Schedule Dialog */}
      <Dialog open={newScheduleOpen} onOpenChange={setNewScheduleOpen}>
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("plan.newScheduleTitle")}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {t("plan.newScheduleDesc")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSchedule} className="mt-2 space-y-3.5">
            <input
              type="text"
              placeholder={t("plan.scheduleTitlePlaceholder")}
              value={sTitle}
              onChange={(e) => setSTitle(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
              required
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                aria-label="Schedule kind"
                value={sKind}
                onChange={(e) => setSKind(e.target.value as ScheduleKind)}
                className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                <option value="EXPENSE">{t("plan.kindExpense")}</option>
                <option value="TRANSFER">{t("plan.kindTransfer")}</option>
                <option value="INCOME">{t("plan.kindIncome")}</option>
              </select>

              <select
                aria-label="Cadence"
                value={sCadence}
                onChange={(e) => setSCadence(e.target.value as ScheduleCadence)}
                className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                {CADENCES.map((c) => (
                  <option key={c} value={c}>
                    {getScheduleCadenceLabel(locale, c)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                placeholder={t("plan.estimatedPkr")}
                value={sAmount}
                onChange={(e) => setSAmount(e.target.value)}
                className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                required
              />
              {sCadence === "CUSTOM_DAYS" ? (
                <input
                  type="number"
                  min="1"
                  max="365"
                  placeholder={t("plan.everyNDays")}
                  value={sIntervalDays}
                  onChange={(e) => setSIntervalDays(e.target.value)}
                  className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                />
              ) : (
                <select
                  aria-label="Category"
                  value={sCategoryId}
                  onChange={(e) => setSCategoryId(e.target.value)}
                  className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="">{t("plan.categoryOptional")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                aria-label="Default wallet"
                value={sWalletId || wallets[0]?.id || ""}
                onChange={(e) => setSWalletId(e.target.value)}
                className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {sKind === "TRANSFER"
                      ? `${t("plan.fromPrefix")} ${w.name}`
                      : `${t("qa.walletLabel")}: ${w.name}`}
                  </option>
                ))}
              </select>

              {sKind === "TRANSFER" ? (
                <select
                  aria-label="Destination wallet"
                  value={sToWalletId}
                  onChange={(e) => setSToWalletId(e.target.value)}
                  className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                  required
                >
                  <option value="">{t("qa.toWallet")}</option>
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {t("plan.toPrefix")} {w.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewScheduleOpen(false)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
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
                  {submitting ? t("common.saving") : t("plan.saveSchedule")}
                </span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Asset / Lease Dialog */}
      <Dialog open={newAssetOpen} onOpenChange={setNewAssetOpen}>
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("plan.newAssetTitle")}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {t("plan.newAssetDesc")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAsset} className="mt-2 space-y-3.5">
            <input
              type="text"
              placeholder={t("plan.assetNamePlaceholder")}
              value={aName}
              onChange={(e) => setAName(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
              required
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                aria-label="Asset type"
                value={aType}
                onChange={(e) => setAType(e.target.value as AssetType)}
                className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                {ASSET_TYPES.map((at) => (
                  <option key={at} value={at}>
                    {getAssetTypeLabel(locale, at)}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="1"
                placeholder={t("plan.upkeepCyclePlaceholder")}
                value={aMaintMonths}
                onChange={(e) => setAMaintMonths(e.target.value)}
                className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder={t("plan.depositLabelPlaceholder")}
                value={aDepositLabel}
                onChange={(e) => setADepositLabel(e.target.value)}
                className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              />
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder={t("plan.depositValuePlaceholder")}
                value={aDepositAmount}
                onChange={(e) => setADepositAmount(e.target.value)}
                className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
              />
            </div>

            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder={t("plan.monthlyRentPlaceholder")}
              value={aMonthlyRent}
              onChange={(e) => setAMonthlyRent(e.target.value)}
              className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-bold text-foreground"
            />

            {aMonthlyRent.trim() ? (
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-bold text-foreground">
                <input
                  type="checkbox"
                  checked={aCreateRentSch}
                  onChange={(e) => setACreateRentSch(e.target.checked)}
                  className="size-4 accent-[#3B5BFF]"
                />
                <span>{t("plan.createRentSchedule")}</span>
              </label>
            ) : null}

            <input
              type="text"
              placeholder={t("common.notesOptional")}
              value={aNotes}
              onChange={(e) => setANotes(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewAssetOpen(false)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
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
                  {submitting ? t("common.saving") : t("plan.saveAsset")}
                </span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <MorningDigestDialog
        open={digestOpen}
        onOpenChange={setDigestOpen}
        workspaceId={activeWorkspace.id}
      />

      <AssetDetailSheet
        assetId={selectedAssetId}
        workspaceId={activeWorkspace.id}
        wallets={wallets}
        parties={parties}
        onClose={() => setSelectedAssetId(null)}
        onMutated={bumpDataRevision}
      />
    </div>
  );
}
