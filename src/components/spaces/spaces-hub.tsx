"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Home,
  LayoutGrid,
  Plus,
  Store,
  User,
  Wallet,
  Warehouse,
} from "lucide-react";
import type {
  WorkspaceRole,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  getRoleLabel,
  getTemplateLabel,
  getWorkspaceTypeLabel,
} from "@/lib/i18n";
import { formatPKR } from "@/lib/ledger-types";
import {
  getWorkspaceAccent,
  type SpaceGroup,
  type WorkspaceModules,
} from "@/lib/workspace-modules";
import { NewWorkspaceDialog } from "@/components/shell/new-workspace-dialog";

interface SpaceOverviewItem {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  type: WorkspaceType;
  template: WorkspaceTemplate;
  currency: string;
  group: SpaceGroup;
  role: WorkspaceRole;
  enabledModules: WorkspaceModules;
  walletBalance: string;
  toReceive: string;
  toPay: string;
  pendingCount: number;
  dueNudgesCount: number;
}

interface CurrencyCombinedSummary {
  currency: string;
  spaceCount: number;
  totalWalletBalance: string;
  totalToReceive: string;
  totalToPay: string;
  totalPendingApprovals: number;
  totalDueNudges: number;
}

interface SpacesOverviewPayload {
  combined: {
    primaryCurrency: string;
    totalWalletBalance: string;
    totalToReceive: string;
    totalToPay: string;
    totalPendingApprovals: number;
    totalDueNudges: number;
    byCurrency: CurrencyCombinedSummary[];
  };
  spaces: SpaceOverviewItem[];
}

type GroupFilter = "ALL" | "BUSINESS" | "LIFE";

function SpaceTypeIcon({
  type,
  className,
}: {
  type: WorkspaceType;
  className?: string;
}) {
  if (type === "BUSINESS") return <Store className={className} />;
  if (type === "BRANCH") return <Building2 className={className} />;
  if (type === "GODOWN") return <Warehouse className={className} />;
  if (type === "HOME") return <Home className={className} />;
  return <User className={className} />;
}

export function SpacesHub() {
  const router = useRouter();
  const { setActiveWorkspaceId, openQuickAdd, dataRevision, workspaces } =
    useWorkspace();
  const canCreateSpace =
    workspaces.length === 0 ||
    workspaces.some(
      (ws) => ws.role === "PRIMARY_OWNER" || ws.role === "CO_OWNER"
    );
  const { locale, t } = useLanguage();

  const [data, setData] = React.useState<SpacesOverviewPayload | null>(null);
  const [loadedRevision, setLoadedRevision] = React.useState<number | null>(
    null
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<GroupFilter>("ALL");
  const [newSpaceOpen, setNewSpaceOpen] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/spaces/overview", {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: SpacesOverviewPayload | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load spaces");
          setLoadedRevision(dataRevision);
          return;
        }
        setErrorMsg(null);
        setData(payload.data);
        setLoadedRevision(dataRevision);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading spaces overview");
        setLoadedRevision(dataRevision);
      });

    return () => {
      cancelled = true;
    };
  }, [dataRevision]);

  const loading = loadedRevision !== dataRevision && !data;

  const spaces = data?.spaces ?? [];
  const businessSpaces = spaces.filter((s) => s.group === "BUSINESS");
  const lifeSpaces = spaces.filter((s) => s.group === "LIFE");

  const showBusinessSection =
    (filter === "ALL" || filter === "BUSINESS") && businessSpaces.length > 0;
  const showLifeSection =
    (filter === "ALL" || filter === "LIFE") && lifeSpaces.length > 0;

  const totalAttention =
    (data?.combined.totalPendingApprovals ?? 0) +
    (data?.combined.totalDueNudges ?? 0);

  const handleOpenSpace = (spaceId: string) => {
    setActiveWorkspaceId(spaceId);
    router.push("/");
  };

  const handleQuickLogSpace = (spaceId: string) => {
    setActiveWorkspaceId(spaceId);
    openQuickAdd();
  };

  const renderSpaceCard = (space: SpaceOverviewItem) => {
    const accent = getWorkspaceAccent(space.type, space.template);
    const attentionCount = space.pendingCount + space.dueNudgesCount;
    const isContributor = space.role === "CONTRIBUTOR";

    return (
      <article
        key={space.id}
        className="bento-card flex flex-col overflow-hidden p-0"
      >
        <div className={`h-2 w-full ${accent.barBg}`} />
        <div className="flex flex-1 flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-border ${accent.iconBg} ${accent.iconText}`}
              >
                <SpaceTypeIcon type={space.type} className="size-5" />
              </span>
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-extrabold text-foreground">
                  {space.name}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-border/30 bg-secondary px-2 py-0.25 text-[10px] font-bold text-foreground">
                    {getWorkspaceTypeLabel(locale, space.type)}
                  </span>
                  <span className="rounded-full bg-secondary/70 px-2 py-0.25 text-[10px] font-semibold text-muted-foreground">
                    {getTemplateLabel(locale, space.template)}
                  </span>
                </div>
              </div>
            </div>

            <span className="shrink-0 rounded-full border border-border bg-card px-2.5 py-0.5 text-[10px] font-extrabold text-foreground">
              {getRoleLabel(locale, space.role)}
            </span>
          </div>

          {/* Metrics Grid */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border-[1.5px] border-border/20 bg-secondary/45 p-2.5">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold text-muted-foreground">
                {t("space.cashLabel")}
              </p>
              <p
                dir="ltr"
                className="tabular-nums mt-0.5 truncate font-display text-sm font-extrabold text-foreground"
              >
                {isContributor ? "—" : formatPKR(space.walletBalance)}
              </p>
            </div>

            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold text-muted-foreground">
                {t("dash.toReceive")}
              </p>
              <p
                dir="ltr"
                className="tabular-nums mt-0.5 truncate font-display text-sm font-extrabold text-emerald-700 dark:text-mint"
              >
                {formatPKR(space.toReceive)}
              </p>
            </div>

            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold text-muted-foreground">
                {t("dash.toPay")}
              </p>
              <p
                dir="ltr"
                className="tabular-nums mt-0.5 truncate font-display text-sm font-extrabold text-coral-strong dark:text-coral"
              >
                {formatPKR(space.toPay)}
              </p>
            </div>
          </div>

          {/* Attention Indicator */}
          {attentionCount > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-amber-pop px-2.5 py-0.5 text-[11px] font-extrabold text-[#141413]">
                <AlertCircle className="size-3" />
                <span>
                  {attentionCount} {t("space.pendingDue")}
                </span>
              </span>
            </div>
          ) : null}

          {/* Actions */}
          <div className="mt-4 flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleOpenSpace(space.id)}
              className="bento-pill bento-press flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-mint px-3 font-display text-xs font-extrabold text-[#141413] hover:bg-mint/90"
            >
              {t("space.openSpace")}
            </button>
            {!isContributor ? (
              <button
                type="button"
                onClick={() => handleQuickLogSpace(space.id)}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-xl bg-cobalt px-3.5 font-display text-xs font-extrabold text-white hover:bg-cobalt/90"
              >
                <Plus className="size-3.5" />
                <span>{t("space.quickLog")}</span>
              </button>
            ) : null}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-cobalt px-3 py-0.5 text-[11px] font-extrabold text-white">
              <LayoutGrid className="size-3.5" />
              <span>{t("nav.allSpaces")}</span>
            </div>
            {totalAttention > 0 ? (
              <span className="tabular-nums inline-flex items-center gap-1 rounded-full border-[1.5px] border-border bg-coral px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-[2px_2px_0px_var(--hf-shadow)]">
                <AlertCircle className="size-3.5" />
                <span>
                  {totalAttention} {t("space.needsAttention")}
                </span>
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("space.hubTitle")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("space.hubSubtitle")}
          </p>
        </div>

        {canCreateSpace ? (
          <button
            type="button"
            onClick={() => setNewSpaceOpen(true)}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-xl bg-cobalt px-4 font-display text-sm font-bold text-white hover:bg-cobalt/90 sm:self-auto"
          >
            <Plus className="size-4" />
            <span>{t("nav.addNewSpace")}</span>
          </button>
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

      {/* Section 1: Combined Summary Bento Row */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="bento-card bg-mint/35 p-4 sm:p-5 dark:bg-mint/20">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-foreground/80">
                {t("space.totalCashAll")}
              </p>
              <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground">
                <Wallet className="size-4" />
              </span>
            </div>
            <p
              dir="ltr"
              className="tabular-nums mt-2 font-display text-2xl font-extrabold text-foreground"
            >
              {formatPKR(data?.combined.totalWalletBalance ?? "0")}
            </p>
          </div>

          <div className="bento-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-muted-foreground">
                {t("space.totalToReceive")}
              </p>
              <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-mint text-[#141413]">
                <ArrowDownLeft className="size-4" />
              </span>
            </div>
            <p
              dir="ltr"
              className="tabular-nums mt-2 font-display text-2xl font-extrabold text-emerald-700 dark:text-mint"
            >
              {formatPKR(data?.combined.totalToReceive ?? "0")}
            </p>
          </div>

          <div className="bento-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-muted-foreground">
                {t("space.totalToPay")}
              </p>
              <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-coral text-white">
                <ArrowUpRight className="size-4" />
              </span>
            </div>
            <p
              dir="ltr"
              className="tabular-nums mt-2 font-display text-2xl font-extrabold text-coral-strong dark:text-coral"
            >
              {formatPKR(data?.combined.totalToPay ?? "0")}
            </p>
          </div>

          <div className="bento-card bg-amber-soft/45 p-4 sm:p-5 dark:bg-amber-soft/20">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-foreground/80">
                {t("space.needsAttention")}
              </p>
              <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-amber-pop text-[#141413]">
                <AlertCircle className="size-4" />
              </span>
            </div>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-foreground">
              {totalAttention}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">
              {t("space.approvalsAndDue")}
            </p>
          </div>
        </section>
      )}

      {/* Section 2: Filter Pills */}
      <div
        role="tablist"
        aria-label="Filter spaces"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            {
              id: "ALL" as const,
              label: `${t("space.filterAll")} (${spaces.length})`,
            },
            {
              id: "BUSINESS" as const,
              label: `${t("space.filterBusiness")} (${businessSpaces.length})`,
            },
            {
              id: "LIFE" as const,
              label: `${t("space.filterLife")} (${lifeSpaces.length})`,
            },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            role="tab"
            aria-selected={filter === pill.id}
            onClick={() => setFilter(pill.id)}
            className={`bento-press min-h-11 cursor-pointer rounded-full border-[1.5px] px-4 font-display text-xs font-extrabold transition-colors ${
              filter === pill.id
                ? "bento-pill border-border bg-mint text-[#141413]"
                : "border-border/35 bg-card text-foreground hover:bg-secondary"
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Section 3: Separated Space Grids */}
      {!loading && spaces.length === 0 ? (
        <div className="bento-card p-8 text-center">
          <p className="font-display text-lg font-extrabold text-foreground">
            {t("space.emptySection")}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {showBusinessSection ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-cobalt" />
                <h2 className="font-display text-lg font-extrabold text-foreground">
                  {t("space.sectionBusinesses")} ({businessSpaces.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {businessSpaces.map(renderSpaceCard)}
              </div>
            </section>
          ) : null}

          {showLifeSection ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-mint" />
                <h2 className="font-display text-lg font-extrabold text-foreground">
                  {t("space.sectionLife")} ({lifeSpaces.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {lifeSpaces.map(renderSpaceCard)}
              </div>
            </section>
          ) : null}
        </div>
      )}

      {/* Section 4: Big Dashed Create New Space Card (Owners Only) */}
      {canCreateSpace ? (
        <button
          type="button"
          onClick={() => setNewSpaceOpen(true)}
          className="bento-press flex min-h-24 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-border/50 bg-secondary/45 px-6 py-5 text-center transition-colors hover:border-border hover:bg-mint/20"
        >
          <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-border bg-card text-cobalt">
            <Plus className="size-5" />
          </span>
          <span className="font-display text-base font-extrabold text-foreground">
            {t("space.createNewCardTitle")}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("space.createNewCardDesc")}
          </span>
        </button>
      ) : null}

      <NewWorkspaceDialog
        open={newSpaceOpen}
        onOpenChange={setNewSpaceOpen}
      />
    </div>
  );
}
