"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Box,
  Layers,
  Lock,
  PackageCheck,
  Plus,
  ReceiptText,
  Search,
  Sparkles,
  Truck,
} from "lucide-react";
import type { UnitMode } from "@/generated/prisma/client";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  getUnitModeLabel,
  getUnitStatusLabel,
  type I18nKey,
} from "@/lib/i18n";
import { NewUnitDialog } from "@/components/units/new-unit-dialog";
import { UnitDetailSheet } from "@/components/units/unit-detail-sheet";
import { InvoiceBuilderSheet } from "@/components/units/invoice-builder-sheet";
import { InvoicePreviewDialog } from "@/components/units/invoice-preview-dialog";
import type { SalesInvoiceDTO } from "@/lib/invoices";
import type { TenantPlanUsageDTO } from "@/lib/plan-limits";
import {
  formatPKR,
  formatShortDate,
  type PartyBalanceItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { UnitSummaryItem } from "@/lib/unit-types";

type UnitTabId =
  | "ALL"
  | "READY"
  | "IN_PROGRESS"
  | "PASS_THROUGH"
  | "RAW_MATERIAL"
  | "SOLD";

const UNIT_TABS: Array<{ id: UnitTabId; labelKey: I18nKey }> = [
  { id: "ALL", labelKey: "units.tabAll" },
  { id: "READY", labelKey: "units.tabReady" },
  { id: "IN_PROGRESS", labelKey: "units.tabInProgress" },
  { id: "PASS_THROUGH", labelKey: "units.tabPassThrough" },
  { id: "RAW_MATERIAL", labelKey: "units.tabRawMaterials" },
  { id: "SOLD", labelKey: "units.tabSold" },
];

function ModeIcon({ mode, className }: { mode: UnitMode; className?: string }) {
  if (mode === "RAW_MATERIAL") return <Layers className={className} />;
  if (mode === "PASS_THROUGH") return <Truck className={className} />;
  if (mode === "REFURBISH" || mode === "MANUFACTURED") {
    return <Sparkles className={className} />;
  }
  return <PackageCheck className={className} />;
}

export function UnitsHub() {
  const searchParams = useSearchParams();
  const initialLowStock = searchParams.get("lowStock") === "1";
  const openParam = searchParams.get("open");

  const { activeWorkspace, dataRevision, bumpDataRevision } = useWorkspace();
  const { locale, t } = useLanguage();
  const [activeTab, setActiveTab] = React.useState<UnitTabId>(
    initialLowStock ? "RAW_MATERIAL" : "ALL"
  );
  const [lowStockOnly, setLowStockOnly] = React.useState(initialLowStock);
  const [searchQuery, setSearchQuery] = React.useState("");

  const [units, setUnits] = React.useState<UnitSummaryItem[]>([]);
  const [wallets, setWallets] = React.useState<WalletBalanceItem[]>([]);
  const [parties, setParties] = React.useState<PartyBalanceItem[]>([]);
  const [canViewProfit, setCanViewProfit] = React.useState(false);
  const [canWriteUnits, setCanWriteUnits] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [newDialogOpen, setNewDialogOpen] = React.useState(false);
  const [selectedUnitId, setSelectedUnitId] = React.useState<string | null>(
    openParam
  );
  const [invoiceBuilderOpen, setInvoiceBuilderOpen] = React.useState(false);
  const [previewInvoice, setPreviewInvoice] =
    React.useState<SalesInvoiceDTO | null>(null);
  const [recentInvoices, setRecentInvoices] = React.useState<SalesInvoiceDTO[]>(
    []
  );
  const [invoicesLocked, setInvoicesLocked] = React.useState(false);

  const workspaceId = activeWorkspace?.id ?? null;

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
        setInvoicesLocked(
          Boolean(
            u &&
              u.monetizationMode === "FREEMIUM" &&
              !u.featureFlags.multiItemInvoices
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId, dataRevision]);

  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    fetch(`/api/v1/workspaces/${workspaceId}/invoices?limit=6`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((payload: { data?: SalesInvoiceDTO[] }) => {
        if (!cancelled) setRecentInvoices(payload.data ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId, dataRevision]);

  // Load wallets & parties for drawers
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

  const queryString = React.useMemo(() => {
    const params = new URLSearchParams();
    if (activeTab === "READY" || activeTab === "IN_PROGRESS" || activeTab === "SOLD") {
      params.set("status", activeTab);
    } else if (activeTab === "PASS_THROUGH" || activeTab === "RAW_MATERIAL") {
      params.set("mode", activeTab);
    }
    if (lowStockOnly) params.set("lowStockOnly", "true");
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    return params.toString();
  }, [activeTab, lowStockOnly, searchQuery]);

  const fetchKey = workspaceId
    ? `${workspaceId}:${queryString}:${dataRevision}`
    : null;

  React.useEffect(() => {
    if (!workspaceId || !fetchKey) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/units?${queryString}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: UnitSummaryItem[] | null;
          error: { message: string } | null;
          meta?: { canViewProfit?: boolean; canWriteUnits?: boolean };
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load units");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setUnits(payload.data);
        setCanViewProfit(Boolean(payload.meta?.canViewProfit));
        setCanWriteUnits(Boolean(payload.meta?.canWriteUnits));
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading units");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, queryString, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  if (!activeWorkspace) {
    return (
      <section className="bento-card p-6 text-center">
        <p className="font-display text-lg font-bold text-foreground">
          {t("common.selectWorkspace")}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("units.title")}
          </h1>
          <p className="tabular-nums mt-1 text-sm text-muted-foreground">
            {activeWorkspace.name} — {units.length} {t("units.trackedSuffix")}
          </p>
        </div>

        {canWriteUnits ? (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {invoicesLocked ? (
              <Link
                href="/settings?tab=billing"
                className="bento-pill bento-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-pop/85 px-4 font-display text-sm font-extrabold text-[#141413]"
              >
                <Lock className="size-4" />
                <span>{t("inv.newBillBtn")}</span>
                <span className="rounded-full border border-[#141413]/40 bg-white px-2 py-0.5 text-[10px] font-extrabold">
                  {t("billing.proBadge")}
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setInvoiceBuilderOpen(true)}
                className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-mint px-4 font-display text-sm font-extrabold text-[#141413] hover:bg-mint/90"
              >
                <ReceiptText className="size-4" />
                <span>{t("inv.newBillBtn")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNewDialogOpen(true)}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 font-display text-sm font-bold text-white hover:bg-cobalt/90"
            >
              <Plus className="size-4" />
              <span>{t("units.newUnitBtn")}</span>
            </button>
          </div>
        ) : null}
      </section>

      {/* Filter Bar */}
      <section className="bento-card space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {UNIT_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`bento-press min-h-10 cursor-pointer rounded-full border-[1.5px] px-3.5 text-xs font-bold ${
                  active
                    ? "bento-pill border-border bg-mint text-[#141413]"
                    : "border-border/30 bg-secondary text-foreground hover:bg-secondary/80"
                }`}
              >
                {t(tab.labelKey)}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] px-3.5 text-xs font-bold ${
              lowStockOnly
                ? "bento-pill border-border bg-coral text-white"
                : "border-border/30 bg-secondary text-foreground"
            }`}
          >
            <AlertTriangle className="size-3.5" />
            <span>{t("units.lowStockOnly")}</span>
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder={t("units.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background ps-10 pe-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
          />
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

      {/* Visual Neo-Bento Unit Grid */}
      {loading && units.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-64 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-64 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      ) : units.length === 0 ? (
        <section className="bento-card p-8 text-center">
          <Box className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-2 font-display text-base font-bold text-foreground">
            {t("units.emptyTitle")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("units.emptyDesc")}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {units.map((unit) => {
            const marginValue = unit.netProfit ?? unit.expectedMargin;
            const marginNum = marginValue !== null ? Number(marginValue) : null;

            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => setSelectedUnitId(unit.id)}
                className="bento-card bento-press flex cursor-pointer flex-col overflow-hidden text-start hover:bg-secondary/30 focus-visible:outline-2 focus-visible:outline-cobalt"
              >
                {/* Cover Photo or Tactile Placeholder */}
                <div className="relative h-36 w-full border-b-[1.5px] border-border/20 bg-secondary/70">
                  {unit.coverPhotoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={unit.coverPhotoUrl}
                      alt={unit.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground/60">
                      <ModeIcon mode={unit.mode} className="size-10" />
                    </div>
                  )}

                  <span className="absolute top-2.5 start-2.5 rounded-lg border border-border bg-card px-2 py-0.5 font-display text-xs font-extrabold text-foreground">
                    {unit.code}
                  </span>

                  <div className="absolute top-2.5 end-2.5 flex items-center gap-1.5">
                    {unit.isLowStock ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-coral px-2.5 py-0.5 text-[10px] font-bold text-white">
                        <AlertTriangle className="size-3" />
                        <span>{t("units.lowStockBadge")}</span>
                      </span>
                    ) : null}
                    <span className="rounded-full border border-border bg-amber-soft px-2.5 py-0.5 text-[10px] font-bold text-[#141413]">
                      {getUnitStatusLabel(locale, unit.status)}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <span className="inline-block rounded-md bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                      {getUnitModeLabel(locale, unit.mode)}
                    </span>
                    <h2 className="mt-1.5 line-clamp-2 font-display text-base font-extrabold text-foreground">
                      {unit.title}
                    </h2>
                    <p className="tabular-nums mt-1 text-xs text-muted-foreground">
                      {t("units.qtyPrefix")} {Number(unit.quantity)}{" "}
                      {unit.unitOfMeasure}
                      {unit.costLayerCount > 0
                        ? ` — ${unit.costLayerCount} ${t("units.costLayers")}`
                        : ""}
                    </p>
                  </div>

                  <div className="mt-3.5 space-y-2 border-t border-border/15 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      {canViewProfit && unit.totalCost !== null ? (
                        <span className="tabular-nums font-semibold text-muted-foreground">
                          {t("units.costPrefix")}{" "}
                          <strong dir="ltr" className="text-foreground">
                            {formatPKR(unit.totalCost)}
                          </strong>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("units.tapForDetails")}
                        </span>
                      )}

                      {unit.actualSalePrice || unit.expectedSalePrice ? (
                        <span
                          dir="ltr"
                          className="tabular-nums font-display text-sm font-extrabold text-foreground"
                        >
                          {formatPKR(
                            unit.actualSalePrice ?? unit.expectedSalePrice ?? "0"
                          )}
                        </span>
                      ) : null}
                    </div>

                    {canViewProfit && marginNum !== null ? (
                      <div
                        className={`tabular-nums inline-flex w-full items-center justify-between rounded-xl border border-border px-2.5 py-1 text-xs font-bold ${
                          marginNum >= 0
                            ? "bg-mint text-[#141413]"
                            : "bg-coral text-white"
                        }`}
                      >
                        <span>
                          {unit.netProfit !== null
                            ? t("units.netProfit")
                            : t("units.estMargin")}
                        </span>
                        <span dir="ltr" className="font-display font-extrabold">
                          {marginNum >= 0 ? "+" : ""}
                          {formatPKR(marginNum)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {recentInvoices.length > 0 ? (
        <section className="bento-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ReceiptText className="size-4 text-cobalt" />
            <h2 className="font-display text-sm font-extrabold text-foreground">
              {t("inv.recentInvoices")} ({recentInvoices.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {recentInvoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => setPreviewInvoice(inv)}
                className="bento-press flex cursor-pointer items-center justify-between gap-2 rounded-xl border-[1.5px] border-border/35 bg-background px-3 py-2.5 text-start hover:bg-mint/20"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-xs font-extrabold text-foreground">
                    {inv.invoiceNumber}
                    {inv.status === "VOIDED" ? (
                      <span className="ms-1.5 rounded-full bg-coral px-1.5 py-0.25 text-[9px] font-extrabold text-white">
                        {t("inv.voidedBadge")}
                      </span>
                    ) : null}
                    {inv.customerName ? ` · ${inv.customerName}` : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatShortDate(inv.issuedAt, locale)} · {inv.items.length} item
                    {inv.items.length === 1 ? "" : "s"}
                  </p>
                </div>
                <span
                  dir="ltr"
                  className="tabular-nums shrink-0 font-display text-xs font-extrabold text-foreground"
                >
                  {formatPKR(inv.totalAmount)}
                </span>
              </button>
            ))}
          </div>
        </section>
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

      <NewUnitDialog
        open={newDialogOpen}
        onOpenChange={setNewDialogOpen}
        workspaceId={activeWorkspace.id}
        wallets={wallets}
        parties={parties}
        onCreated={bumpDataRevision}
      />

      <UnitDetailSheet
        unitId={selectedUnitId}
        workspaceId={activeWorkspace.id}
        wallets={wallets}
        parties={parties}
        otherUnits={units}
        onClose={() => setSelectedUnitId(null)}
        onMutated={bumpDataRevision}
      />
    </div>
  );
}
