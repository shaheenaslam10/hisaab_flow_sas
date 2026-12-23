"use client";

import * as React from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  Check,
  Handshake,
  Layers,
  Plus,
  QrCode,
  ShoppingBag,
  Split,
  Trash2,
} from "lucide-react";
import type { UnitCostType, UnitStatus } from "@/generated/prisma/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WorkLogDialog } from "@/components/people/work-log-dialog";
import { UnitQrDialog } from "@/components/units/unit-qr-dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  getUnitCostTypeLabel,
  getUnitModeLabel,
  getUnitStatusLabel,
} from "@/lib/i18n";
import { compressImageToWebP } from "@/lib/image-compress";
import type { AgreementSummaryItem } from "@/lib/agreement-types";
import {
  formatPKR,
  formatShortDate,
  type PartyBalanceItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { UnitDetailItem, UnitSummaryItem } from "@/lib/unit-types";

const COST_TYPES: UnitCostType[] = [
  "PURCHASE",
  "REPAIR",
  "POLISH",
  "MIRROR",
  "FITTINGS",
  "TRANSPORT",
  "RAW_MATERIAL",
  "PASS_THROUGH_SOURCE",
  "OTHER",
];

const QUICK_STATUSES: UnitStatus[] = ["IN_PROGRESS", "READY", "BOOKED"];

type ActiveActionPanel = "none" | "add-cost" | "sell" | "stock";

interface WalletSplitRow {
  rowId: string;
  walletId: string;
  amount: string;
}

export function UnitDetailSheet({
  unitId,
  workspaceId,
  wallets,
  parties,
  otherUnits,
  onClose,
  onMutated,
}: {
  unitId: string | null;
  workspaceId: string;
  wallets: WalletBalanceItem[];
  parties: PartyBalanceItem[];
  otherUnits: UnitSummaryItem[];
  onClose: () => void;
  onMutated: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const { locale, t } = useLanguage();
  const [unit, setUnit] = React.useState<UnitDetailItem | null>(null);
  const [qrOpen, setQrOpen] = React.useState(false);
  const [canViewProfit, setCanViewProfit] = React.useState(false);
  const [canWriteUnits, setCanWriteUnits] = React.useState(false);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [actionPanel, setActionPanel] = React.useState<ActiveActionPanel>("none");
  const [uploadingPhoto, setUploadingPhoto] = React.useState(false);

  // Add Cost state
  const [costType, setCostType] = React.useState<UnitCostType>("POLISH");
  const [costLabel, setCostLabel] = React.useState("");
  const [costAmount, setCostAmount] = React.useState("");
  const [costPayMode, setCostPayMode] = React.useState<"wallet" | "credit">(
    "wallet"
  );
  const [costWalletId, setCostWalletId] = React.useState("");
  const [costPartyId, setCostPartyId] = React.useState("");

  // Sell Unit state
  const [salePrice, setSalePrice] = React.useState("");
  const [qtySold, setQtySold] = React.useState("1");
  const [customerPartyId, setCustomerPartyId] = React.useState("");
  const [splitSale, setSplitSale] = React.useState(false);
  const [singleSaleWalletId, setSingleSaleWalletId] = React.useState("");
  const [saleSplits, setSaleSplits] = React.useState<WalletSplitRow[]>([
    { rowId: "s-1", walletId: "", amount: "" },
    { rowId: "s-2", walletId: "", amount: "" },
  ]);

  // Stock Restock / Consume state
  const [stockOp, setStockOp] = React.useState<"RESTOCK" | "CONSUME">("RESTOCK");
  const [stockQty, setStockQty] = React.useState("");
  const [stockCost, setStockCost] = React.useState("");
  const [stockWalletId, setStockWalletId] = React.useState("");
  const [stockTargetUnitId, setStockTargetUnitId] = React.useState("");

  const [partnerAgreements, setPartnerAgreements] = React.useState<
    AgreementSummaryItem[]
  >([]);
  const [partnerSplitOpen, setPartnerSplitOpen] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);

  const defaultWalletId =
    wallets.find((w) => !w.isExternalCustodian)?.id ?? wallets[0]?.id ?? "";

  const fetchKey = unitId ? `${workspaceId}:${unitId}:${reloadTick}` : null;

  React.useEffect(() => {
    if (!unitId || !fetchKey) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/units/${unitId}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: UnitDetailItem | null;
          error: { message: string } | null;
          meta?: { canViewProfit?: boolean; canWriteUnits?: boolean };
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load unit");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setUnit(payload.data);
        setCanViewProfit(Boolean(payload.meta?.canViewProfit));
        setCanWriteUnits(Boolean(payload.meta?.canWriteUnits));
        setSalePrice(payload.data.expectedSalePrice ?? "");
        setCustomerPartyId(payload.data.customerPartyId ?? "");
        setLoadedKey(fetchKey);

        if (payload.data.status === "SOLD" && payload.meta?.canViewProfit) {
          fetch(`/api/v1/workspaces/${workspaceId}/agreements`, {
            credentials: "include",
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : { data: [] }))
            .then((agrPayload) => {
              if (cancelled) return;
              const all = (agrPayload.data ?? []) as AgreementSummaryItem[];
              setPartnerAgreements(
                all.filter(
                  (a) =>
                    a.isActive &&
                    (a.kind === "PARTNER_UNIT_SPLIT" ||
                      a.kind === "PARTNER_BRANCH_SPLIT")
                )
              );
            })
            .catch(() => {});
        } else {
          setPartnerAgreements([]);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading unit details");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, unitId, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey && !unit;

  const refreshDetail = () => {
    setReloadTick((t) => t + 1);
    onMutated();
  };

  const handleUploadPhoto = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file || !unit) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file);
      const formData = new FormData();
      formData.append("file", compressed);
      formData.append("entityType", "UNIT");
      formData.append("entityId", unit.id);

      const res = await fetch(`/api/v1/workspaces/${workspaceId}/uploads`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Photo upload failed");
        return;
      }
      refreshDetail();
    } catch {
      setErrorMsg("Could not upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleStatusChange = async (nextStatus: UnitStatus) => {
    if (!unit) return;
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/units/${unit.id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res.ok) refreshDetail();
    } catch {
      setErrorMsg("Could not update status");
    }
  };

  const handleAddCost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!unit) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const walletToUse = costWalletId || defaultWalletId;
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/units/${unit.id}/costs`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            costType,
            label: costLabel.trim() || getUnitCostTypeLabel(locale, costType),
            amount: costAmount,
            paidByWalletId: costPayMode === "wallet" ? walletToUse : null,
            partyId: costPayMode === "credit" ? costPartyId || null : null,
          }),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not add cost layer");
        return;
      }
      setCostLabel("");
      setCostAmount("");
      setActionPanel("none");
      refreshDetail();
    } catch {
      setErrorMsg("Network error adding cost");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSellUnit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!unit) return;
    const totalSale = Number(salePrice) || 0;
    if (totalSale <= 0) {
      setErrorMsg("Enter a valid sale price");
      return;
    }

    const walletSplits: Array<{ walletId: string; amount: string }> = [];
    if (splitSale) {
      for (const row of saleSplits) {
        const amt = Number(row.amount) || 0;
        const wId = row.walletId || defaultWalletId;
        if (amt > 0 && wId) {
          walletSplits.push({ walletId: wId, amount: amt.toFixed(2) });
        }
      }
    } else {
      const wId = singleSaleWalletId || defaultWalletId;
      if (wId) {
        walletSplits.push({ walletId: wId, amount: totalSale.toFixed(2) });
      }
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/units/${unit.id}/sell`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            salePrice: totalSale.toFixed(2),
            quantitySold: qtySold || "1",
            customerPartyId: customerPartyId || null,
            walletSplits,
          }),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not record sale");
        return;
      }
      setActionPanel("none");
      refreshDetail();
    } catch {
      setErrorMsg("Network error recording sale");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStockAdjust = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!unit) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/units/${unit.id}/stock`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            operation: stockOp,
            quantity: stockQty,
            unitCostAmount: stockCost.trim() || null,
            paidByWalletId:
              stockOp === "RESTOCK" ? stockWalletId || defaultWalletId : null,
            targetUnitId:
              stockOp === "CONSUME" ? stockTargetUnitId || null : null,
          }),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not update stock");
        return;
      }
      setStockQty("");
      setStockCost("");
      setActionPanel("none");
      refreshDetail();
    } catch {
      setErrorMsg("Network error updating stock");
    } finally {
      setSubmitting(false);
    }
  };

  const targetableUnits = otherUnits.filter(
    (u) =>
      u.id !== unit?.id &&
      (u.mode === "MANUFACTURED" || u.mode === "REFURBISH") &&
      u.status !== "SOLD"
  );

  const saleSplitSum = saleSplits.reduce(
    (s, r) => s + (Number(r.amount) || 0),
    0
  );
  const saleCreditRemainder = Math.max(
    0,
    Math.round(((Number(salePrice) || 0) - saleSplitSum) * 100) / 100
  );

  return (
    <Sheet
      open={Boolean(unitId)}
      onOpenChange={(open) => {
        if (!open) {
          setActionPanel("none");
          setUnit(null);
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl overflow-y-auto border-s-[1.5px] border-border bg-card p-0"
      >
        {loading ? (
          <div className="space-y-4 p-6">
            <div className="h-8 w-48 animate-pulse rounded-xl bg-secondary" />
            <div className="h-36 animate-pulse rounded-2xl bg-secondary" />
            <div className="h-44 animate-pulse rounded-2xl bg-secondary" />
          </div>
        ) : !unit ? (
          <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
            <SheetHeader className="text-center">
              <SheetTitle className="font-display text-lg font-extrabold text-foreground">
                {errorMsg ?? t("units.notFound")}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                {t("units.notFoundDesc")}
              </SheetDescription>
            </SheetHeader>
            <button
              type="button"
              onClick={() => {
                setActionPanel("none");
                setUnit(null);
                setErrorMsg(null);
                onClose();
              }}
              className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-mint px-5 font-display text-sm font-extrabold text-[#141413]"
            >
              {t("common.close")}
            </button>
          </div>
        ) : (
          <>
            <SheetHeader className="border-b-[1.5px] border-border/15 bg-secondary/40 px-5 pt-5 pb-4 text-start">
              <div className="flex flex-wrap items-center justify-between gap-2 pe-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-border bg-mint px-2 py-0.5 font-display text-xs font-extrabold text-[#141413]">
                    {unit.code}
                  </span>
                  <span className="rounded-full border border-border/40 bg-card px-2.5 py-0.5 text-xs font-bold text-foreground">
                    {getUnitModeLabel(locale, unit.mode)}
                  </span>
                  <span className="rounded-full border border-border/40 bg-amber-soft px-2.5 py-0.5 text-xs font-bold text-[#141413]">
                    {getUnitStatusLabel(locale, unit.status)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="bento-pill bento-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3 text-xs font-bold text-foreground hover:bg-mint/40"
                >
                  <QrCode className="size-3.5 text-cobalt" />
                  <span>{t("units.qrTag")}</span>
                </button>
              </div>
              <SheetTitle className="mt-1 font-display text-xl font-extrabold text-foreground">
                {unit.title}
              </SheetTitle>
              {unit.description ? (
                <SheetDescription className="text-sm text-muted-foreground">
                  {unit.description}
                </SheetDescription>
              ) : null}
            </SheetHeader>

            <div className="space-y-5 p-5">
              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong dark:text-coral"
                >
                  {errorMsg}
                </div>
              ) : null}

              {/* Photo Gallery + Quick Add Photo */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-display text-sm font-extrabold text-foreground">
                    {t("units.photos")} ({unit.attachments.length})
                  </h3>
                  {canWriteUnits ? (
                    <label className="bento-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border bg-secondary px-3 text-xs font-bold text-foreground hover:bg-secondary/80">
                      <Camera className="size-3.5 text-cobalt" />
                      <span>
                        {uploadingPhoto ? t("common.uploading") : t("units.addPhoto")}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => void handleUploadPhoto(e)}
                        disabled={uploadingPhoto}
                        className="sr-only"
                      />
                    </label>
                  ) : null}
                </div>

                {unit.attachments.length > 0 ? (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {unit.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 overflow-hidden rounded-xl border-[1.5px] border-border"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={att.url}
                          alt={att.caption ?? unit.title}
                          className="h-24 w-28 object-cover"
                        />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-border/40 bg-secondary/30 p-3 text-center text-xs text-muted-foreground">
                    {t("units.noPhotos")}
                  </p>
                )}
              </div>

              {/* Financial & Stock Snapshot */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="min-w-0 rounded-xl border-[1.5px] border-border/30 bg-secondary/50 p-3">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    {t("units.quantity")}
                  </p>
                  <p className="tabular-nums mt-0.5 break-words font-display text-base font-extrabold text-foreground sm:text-lg">
                    {Number(unit.quantity)} {unit.unitOfMeasure}
                  </p>
                </div>

                {canViewProfit && unit.totalCost !== null ? (
                  <div className="min-w-0 rounded-xl border-[1.5px] border-border/30 bg-secondary/50 p-3">
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      {t("units.totalCost")}
                    </p>
                    <p
                      dir="ltr"
                      className="tabular-nums mt-0.5 break-words text-start font-display text-base font-extrabold text-coral-strong dark:text-coral sm:text-lg"
                    >
                      {formatPKR(unit.totalCost)}
                    </p>
                  </div>
                ) : null}

                {unit.actualSalePrice || unit.expectedSalePrice ? (
                  <div className="min-w-0 rounded-xl border-[1.5px] border-border bg-mint/30 p-3 dark:bg-mint/15">
                    <p className="text-[11px] font-semibold text-foreground/80">
                      {unit.actualSalePrice
                        ? t("units.soldFor")
                        : t("units.expectedSale")}
                    </p>
                    <p
                      dir="ltr"
                      className="tabular-nums mt-0.5 break-words text-start font-display text-base font-extrabold text-foreground sm:text-lg"
                    >
                      {formatPKR(
                        unit.actualSalePrice ?? unit.expectedSalePrice ?? "0"
                      )}
                    </p>
                  </div>
                ) : null}
              </div>

              {canViewProfit && (unit.netProfit !== null || unit.expectedMargin !== null) ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-[1.5px] border-border bg-mint px-4 py-2.5 text-[#141413]">
                  <span className="text-xs font-bold">
                    {unit.netProfit !== null
                      ? t("units.realizedNetProfit")
                      : t("units.projectedMargin")}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      dir="ltr"
                      className="tabular-nums font-display text-base font-extrabold"
                    >
                      {formatPKR(unit.netProfit ?? unit.expectedMargin ?? "0")}
                    </span>
                    {unit.status === "SOLD" && partnerAgreements.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setPartnerSplitOpen(true)}
                        className="bento-pill bento-press inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#141413] px-2.5 text-[11px] font-bold text-[#FAF8F4]"
                      >
                        <Handshake className="size-3.5" />
                        <span>{t("units.logPartnerSplit")}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* Action Buttons Bar */}
              {canWriteUnits ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActionPanel(
                        actionPanel === "add-cost" ? "none" : "add-cost"
                      )
                    }
                    className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-pop px-3.5 text-xs font-bold text-[#141413]"
                  >
                    <Plus className="size-4" />
                    <span>{t("units.addCostLayer")}</span>
                  </button>

                  {unit.mode !== "RAW_MATERIAL" && unit.status !== "SOLD" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setActionPanel(actionPanel === "sell" ? "none" : "sell")
                      }
                      className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-3.5 text-xs font-bold text-white"
                    >
                      <ShoppingBag className="size-4" />
                      <span>{t("action.recordSale")}</span>
                    </button>
                  ) : null}

                  {unit.mode === "RAW_MATERIAL" || unit.mode === "STOCK" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setActionPanel(actionPanel === "stock" ? "none" : "stock")
                      }
                      className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-mint px-3.5 text-xs font-bold text-[#141413]"
                    >
                      <Layers className="size-4" />
                      <span>{t("units.restockConsume")}</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Quick Status Pills */}
              {canWriteUnits && unit.status !== "SOLD" && unit.mode !== "RAW_MATERIAL" ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">
                    {t("units.statusLabel")}
                  </span>
                  {QUICK_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleStatusChange(st)}
                      className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold ${
                        unit.status === st
                          ? "border-border bg-[#141413] text-[#FAF8F4] dark:bg-[#F5F3EE] dark:text-[#141413]"
                          : "border-border/30 bg-secondary text-foreground"
                      }`}
                    >
                      {getUnitStatusLabel(locale, st)}
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Inline Panel: Add Cost Layer */}
              {actionPanel === "add-cost" ? (
                <form
                  onSubmit={handleAddCost}
                  className="space-y-3 rounded-2xl border-[1.5px] border-border bg-secondary/50 p-4"
                >
                  <p className="font-display text-sm font-extrabold text-foreground">
                    {t("units.addCostHeader")}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <select
                      aria-label="Cost type"
                      value={costType}
                      onChange={(e) =>
                        setCostType(e.target.value as UnitCostType)
                      }
                      className="min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-semibold text-foreground"
                    >
                      {COST_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {getUnitCostTypeLabel(locale, ct)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="1"
                      placeholder={t("common.amountPkr")}
                      value={costAmount}
                      onChange={(e) => setCostAmount(e.target.value)}
                      className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    placeholder={t("units.costLabelPlaceholder")}
                    value={costLabel}
                    onChange={(e) => setCostLabel(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCostPayMode("wallet")}
                      className={`min-h-10 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                        costPayMode === "wallet"
                          ? "border-border bg-cobalt text-white"
                          : "border-border/30 bg-card text-foreground"
                      }`}
                    >
                      {t("units.paidByWallet")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCostPayMode("credit")}
                      className={`min-h-10 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                        costPayMode === "credit"
                          ? "border-border bg-coral text-white"
                          : "border-border/30 bg-card text-foreground"
                      }`}
                    >
                      {t("units.creditPartyPayable")}
                    </button>
                  </div>
                  {costPayMode === "wallet" ? (
                    <select
                      aria-label="Wallet paying cost"
                      value={costWalletId || defaultWalletId}
                      onChange={(e) => setCostWalletId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({formatPKR(w.currentBalance)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Supplier party on credit"
                      value={costPartyId}
                      onChange={(e) => setCostPartyId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                      required
                    >
                      <option value="">{t("units.selectSupplierWorker")}</option>
                      {parties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionPanel("none")}
                      className="min-h-10 cursor-pointer rounded-xl px-3 text-xs font-semibold text-muted-foreground"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
                    >
                      <Check className="size-4" />
                      <span>
                        {submitting ? t("common.saving") : t("units.saveCost")}
                      </span>
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Inline Panel: Record Sale (Single or Multi-Wallet Split) */}
              {actionPanel === "sell" ? (
                <form
                  onSubmit={handleSellUnit}
                  className="space-y-3 rounded-2xl border-[1.5px] border-border bg-mint/20 p-4 dark:bg-mint/10"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-sm font-extrabold text-foreground">
                      {t("units.recordUnitSale")}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSplitSale((s) => !s)}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-bold ${
                        splitSale ? "bg-cobalt text-white" : "bg-card text-foreground"
                      }`}
                    >
                      <Split className="size-3.5" />
                      <span>
                        {splitSale
                          ? t("units.singleWallet")
                          : t("units.splitWallets")}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-foreground">
                        {t("units.salePricePkr")}
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="1"
                        value={salePrice}
                        onChange={(e) => setSalePrice(e.target.value)}
                        className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-foreground">
                        {t("units.qtySold")}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        max={Number(unit.quantity)}
                        value={qtySold}
                        onChange={(e) => setQtySold(e.target.value)}
                        className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                      />
                    </div>
                  </div>

                  <select
                    aria-label="Customer party"
                    value={customerPartyId}
                    onChange={(e) => setCustomerPartyId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                  >
                    <option value="">{t("units.walkInCustomer")}</option>
                    {parties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  {!splitSale ? (
                    <select
                      aria-label="Receiving wallet"
                      value={singleSaleWalletId || defaultWalletId}
                      onChange={(e) => setSingleSaleWalletId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {t("units.receiveInto")} {w.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="space-y-2">
                      {saleSplits.map((row) => (
                        <div
                          key={row.rowId}
                          className="grid grid-cols-12 items-center gap-2"
                        >
                          <select
                            aria-label="Split receiving wallet"
                            value={row.walletId || defaultWalletId}
                            onChange={(e) =>
                              setSaleSplits((prev) =>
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
                              setSaleSplits((prev) =>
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
                              setSaleSplits((prev) =>
                                prev.length > 1
                                  ? prev.filter((r) => r.rowId !== row.rowId)
                                  : prev
                              )
                            }
                            aria-label="Remove split"
                            className="col-span-2 flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-border/30 bg-card text-muted-foreground"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <button
                          type="button"
                          onClick={() =>
                            setSaleSplits((prev) => [
                              ...prev,
                              {
                                rowId: `s-${Date.now()}`,
                                walletId: defaultWalletId,
                                amount: "",
                              },
                            ])
                          }
                          className="cursor-pointer underline"
                        >
                          {t("units.addWalletShort")}
                        </button>
                        <span className="tabular-nums">
                          {t("qa.creditDue")}:{" "}
                          <span dir="ltr">{formatPKR(saleCreditRemainder)}</span>
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionPanel("none")}
                      className="min-h-10 cursor-pointer rounded-xl px-3 text-xs font-semibold text-muted-foreground"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
                    >
                      <Check className="size-4" />
                      <span>
                        {submitting ? t("units.posting") : t("units.completeSale")}
                      </span>
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Inline Panel: Restock / Consume Raw Material */}
              {actionPanel === "stock" ? (
                <form
                  onSubmit={handleStockAdjust}
                  className="space-y-3 rounded-2xl border-[1.5px] border-border bg-secondary/50 p-4"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStockOp("RESTOCK")}
                      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] text-xs font-bold ${
                        stockOp === "RESTOCK"
                          ? "border-border bg-mint text-[#141413]"
                          : "border-border/30 bg-card text-foreground"
                      }`}
                    >
                      <ArrowDownToLine className="size-3.5" />
                      <span>{t("units.restockBtn")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockOp("CONSUME")}
                      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] text-xs font-bold ${
                        stockOp === "CONSUME"
                          ? "border-border bg-coral text-white"
                          : "border-border/30 bg-card text-foreground"
                      }`}
                    >
                      <ArrowUpFromLine className="size-3.5" />
                      <span>{t("units.consumeBtn")}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      placeholder={`${t("units.qty")} (${unit.unitOfMeasure})`}
                      value={stockQty}
                      onChange={(e) => setStockQty(e.target.value)}
                      className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                      required
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      placeholder={
                        stockOp === "RESTOCK"
                          ? t("units.totalCostPkr")
                          : t("units.allocatedCostOptional")
                      }
                      value={stockCost}
                      onChange={(e) => setStockCost(e.target.value)}
                      className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    />
                  </div>

                  {stockOp === "RESTOCK" ? (
                    <select
                      aria-label="Restock wallet"
                      value={stockWalletId || defaultWalletId}
                      onChange={(e) => setStockWalletId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {t("units.payFrom")} {w.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Target unit consuming material"
                      value={stockTargetUnitId}
                      onChange={(e) => setStockTargetUnitId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    >
                      <option value="">{t("units.generalWorkshopUse")}</option>
                      {targetableUnits.map((tu) => (
                        <option key={tu.id} value={tu.id}>
                          {tu.code} — {tu.title}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionPanel("none")}
                      className="min-h-10 cursor-pointer rounded-xl px-3 text-xs font-semibold text-muted-foreground"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
                    >
                      <Check className="size-4" />
                      <span>
                        {submitting
                          ? t("common.updating")
                          : stockOp === "RESTOCK"
                            ? t("units.addStock")
                            : t("units.consumeStock")}
                      </span>
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Visual Cost Stack Timeline */}
              <div>
                <h3 className="font-display text-sm font-extrabold text-foreground">
                  {t("units.layeredCostStack")} ({unit.costLayerCount})
                </h3>
                {!canViewProfit ? (
                  <p className="mt-2 rounded-xl border border-border/30 bg-secondary/50 p-3 text-xs text-muted-foreground">
                    {t("units.costsHiddenRole")}
                  </p>
                ) : unit.costs.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-border/20 bg-secondary/40 p-3 text-xs text-muted-foreground">
                    {t("units.noCostLayers")}
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {unit.costs.map((cost) => (
                      <div
                        key={cost.id}
                        className="flex items-center justify-between gap-3 rounded-xl border-[1.5px] border-border/30 bg-background px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                              {getUnitCostTypeLabel(locale, cost.costType)}
                            </span>
                            <span className="truncate text-xs font-bold text-foreground">
                              {cost.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {cost.paidByWalletName
                              ? `${t("units.paidVia")} ${cost.paidByWalletName}`
                              : cost.partyName
                                ? `${t("units.creditPayablePrefix")} ${cost.partyName}`
                                : t("units.internalAllocation")}{" "}
                            ({formatShortDate(cost.occurredAt)})
                          </p>
                        </div>
                        <span
                          dir="ltr"
                          className="tabular-nums shrink-0 font-display text-sm font-extrabold text-foreground"
                        >
                          {formatPKR(cost.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>

      {qrOpen && unit ? (
        <UnitQrDialog
          open={qrOpen}
          onOpenChange={setQrOpen}
          workspaceName={activeWorkspace?.name ?? "HisaabFlow"}
          unit={{ id: unit.id, code: unit.code, title: unit.title }}
        />
      ) : null}

      {partnerSplitOpen && unit && partnerAgreements.length > 0 ? (
        <WorkLogDialog
          key={`ps-${unit.id}`}
          open={partnerSplitOpen}
          onOpenChange={setPartnerSplitOpen}
          workspaceId={workspaceId}
          agreements={partnerAgreements}
          units={otherUnits}
          initialUnitId={unit.id}
          initialTitle={`Partner Profit Split — ${unit.code} ${unit.title}`}
          initialGrossAmount={unit.netProfit ?? undefined}
          canApprove={canWriteUnits}
          onCreated={refreshDetail}
        />
      ) : null}
    </Sheet>
  );
}
