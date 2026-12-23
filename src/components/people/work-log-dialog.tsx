"use client";

import * as React from "react";
import { Camera, Check, DownloadCloud, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { compressImageToWebP } from "@/lib/image-compress";
import {
  enqueueOfflineRequest,
  isBrowserOffline,
  isNetworkFailure,
} from "@/lib/offline-queue";
import { useLanguage } from "@/components/shell/language-context";
import { getRateTypeLabel } from "@/lib/i18n";
import { formatPKR } from "@/lib/ledger-types";
import type {
  AgreementSummaryItem,
  ContributorUnitOption,
} from "@/lib/agreement-types";

function computePreviewPayable(
  agreement: AgreementSummaryItem | null,
  quantityStr: string,
  grossStr: string,
  deductionStr: string
): number {
  if (!agreement) return 0;
  const qty = Number(quantityStr) || 1;
  const gross = Number(grossStr) || 0;
  const ded = Number(deductionStr) || 0;
  const fixed = agreement.fixedAmount ? Number(agreement.fixedAmount) : 0;
  const pct = agreement.profitSharePct ? Number(agreement.profitSharePct) : 0;
  const netBase = Math.max(0, gross - ded);

  switch (agreement.rateType) {
    case "PERCENT_PROFIT":
      return Math.round(((netBase * pct) / 100) * 100) / 100;
    case "HYBRID_RENT_PLUS_SPLIT":
      return Math.round((fixed + (netBase * pct) / 100) * 100) / 100;
    case "FIXED_DAILY":
    case "FIXED_MONTHLY":
      return gross > 0 ? netBase : fixed;
    case "PER_PIECE":
    default:
      if (gross > 0) return netBase;
      if (fixed > 0) return Math.max(0, qty * fixed - ded);
      return 0;
  }
}

export function WorkLogDialog({
  open,
  onOpenChange,
  workspaceId,
  agreements,
  initialAgreementId,
  units = [],
  initialUnitId,
  initialTitle,
  initialGrossAmount,
  isContributor = false,
  canApprove = false,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  agreements: AgreementSummaryItem[];
  initialAgreementId?: string | null;
  units?: ContributorUnitOption[];
  initialUnitId?: string | null;
  initialTitle?: string;
  initialGrossAmount?: string;
  isContributor?: boolean;
  canApprove?: boolean;
  onCreated: () => void;
}) {
  const { locale, t } = useLanguage();
  const [agreementId, setAgreementId] = React.useState(
    initialAgreementId ?? agreements[0]?.id ?? ""
  );
  const [title, setTitle] = React.useState(initialTitle ?? "");
  const [quantity, setQuantity] = React.useState("1");
  const [grossAmount, setGrossAmount] = React.useState(initialGrossAmount ?? "");
  const [deductionAmount, setDeductionAmount] = React.useState("0");
  const [unitId, setUnitId] = React.useState(initialUnitId ?? "");
  const [addCostToUnit, setAddCostToUnit] = React.useState(false);
  const [autoApprove, setAutoApprove] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [photo, setPhoto] = React.useState<{
    id: string;
    url: string;
    sizeKb: number;
  } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [pullingProfit, setPullingProfit] = React.useState(false);
  const [pulledProfitNote, setPulledProfitNote] = React.useState<string | null>(null);
  const [periodFrom, setPeriodFrom] = React.useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [periodTo, setPeriodTo] = React.useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });

  const selectedAgreement =
    agreements.find((a) => a.id === (agreementId || agreements[0]?.id)) ?? null;

  const isPartnerPeriodSplit =
    !isContributor &&
    Boolean(
      selectedAgreement &&
        (selectedAgreement.rateType === "HYBRID_RENT_PLUS_SPLIT" ||
          selectedAgreement.kind === "PARTNER_BRANCH_SPLIT")
    );

  const handlePullPeriodProfit = async () => {
    setPullingProfit(true);
    setErrorMsg(null);
    setPulledProfitNote(null);
    try {
      const qs = new URLSearchParams();
      if (periodFrom) qs.set("from", periodFrom);
      if (periodTo) qs.set("to", periodTo);
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/reports/summary?${qs.toString()}`,
        { credentials: "include", cache: "no-store" }
      );
      const payload = (await res.json()) as {
        data: {
          unitsNetProfit: string | null;
          netCashflow: string;
          unitsSoldCount: number;
        } | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not pull period net profit");
        return;
      }
      const unitProfit =
        payload.data.unitsNetProfit !== null
          ? Number(payload.data.unitsNetProfit)
          : null;
      const cashflow = Number(payload.data.netCashflow) || 0;
      const resolvedProfit = Math.max(
        0,
        unitProfit !== null && payload.data.unitsSoldCount > 0
          ? unitProfit
          : cashflow
      );
      setGrossAmount(resolvedProfit.toFixed(2));
      setPulledProfitNote(
        `${t("worklog.pulledFromPrefix")} (${periodFrom} → ${periodTo}): ${formatPKR(resolvedProfit)}`
      );
      if (!title.trim() && selectedAgreement) {
        setTitle(`${selectedAgreement.title} (${periodFrom} to ${periodTo})`);
      }
    } catch {
      setErrorMsg("Network error pulling period net profit");
    } finally {
      setPullingProfit(false);
    }
  };

  const calculatedPayable = computePreviewPayable(
    selectedAgreement,
    quantity,
    grossAmount,
    deductionAmount
  );

  const handlePhotoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file);
      const formData = new FormData();
      formData.append("file", compressed);
      formData.append("entityType", "WORK_LOG");

      const res = await fetch(`/api/v1/workspaces/${workspaceId}/uploads`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const payload = (await res.json()) as {
        data: { id: string; url: string; sizeBytes: number } | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Photo upload failed");
        return;
      }
      setPhoto({
        id: payload.data.id,
        url: payload.data.url,
        sizeKb: Math.max(1, Math.round(payload.data.sizeBytes / 1024)),
      });
    } catch {
      setErrorMsg("Could not compress or upload photo");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedAgreement) {
      setErrorMsg("Select an agreement first");
      return;
    }
    if (title.trim().length < 2) {
      setErrorMsg("Add a short description of the work or trip");
      return;
    }
    if (calculatedPayable <= 0) {
      setErrorMsg("Enter an amount so calculated payable is greater than 0");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const requestEndpoint = `/api/v1/workspaces/${workspaceId}/work-logs`;
    const requestBody: Record<string, unknown> = {
      agreementId: selectedAgreement.id,
      unitId: unitId || null,
      title: title.trim(),
      quantity: quantity || "1",
      grossAmount: grossAmount || calculatedPayable.toFixed(2),
      deductionAmount: deductionAmount || "0",
      payableAmount: calculatedPayable.toFixed(2),
      addCostToUnit: Boolean(unitId && addCostToUnit),
      notes: notes.trim() || null,
      autoApprove: !isContributor && canApprove && autoApprove,
      attachmentIds: photo ? [photo.id] : [],
    };

    const queueWorkLogOffline = () => {
      enqueueOfflineRequest({
        workspaceId,
        endpoint: requestEndpoint,
        label: `${title.trim()} (${formatPKR(calculatedPayable)})`,
        kind: "WORK_LOG",
        body: requestBody,
      });
      onCreated();
      onOpenChange(false);
    };

    if (isBrowserOffline()) {
      queueWorkLogOffline();
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch(requestEndpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not submit log");
        return;
      }
      onCreated();
      onOpenChange(false);
    } catch (err) {
      if (isNetworkFailure(err)) {
        queueWorkLogOffline();
        return;
      }
      setErrorMsg("Network error submitting work log");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-h-[90vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {isContributor ? t("worklog.submitTitle") : t("worklog.logTitle")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {selectedAgreement
              ? `${selectedAgreement.partyName} — ${getRateTypeLabel(locale, selectedAgreement.rateType)}`
              : t("worklog.defaultDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          {agreements.length > 1 ? (
            <div>
              <label
                htmlFor="wl-agreement"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("worklog.agreementLabel")}
              </label>
              <select
                id="wl-agreement"
                value={selectedAgreement?.id ?? ""}
                onChange={(e) => setAgreementId(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                {agreements.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.partyName} — {a.title}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="wl-title"
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              {t("worklog.descLabel")}
            </label>
            <input
              id="wl-title"
              type="text"
              placeholder={t("worklog.descPlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              required
            />
          </div>

          {isPartnerPeriodSplit ? (
            <div className="space-y-2 rounded-2xl border-[1.5px] border-border/35 bg-amber-soft/45 p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="wl-period-from"
                    className="mb-1 block text-[11px] font-bold text-foreground"
                  >
                    {t("worklog.periodFrom")}
                  </label>
                  <input
                    id="wl-period-from"
                    type="date"
                    value={periodFrom}
                    onChange={(e) => setPeriodFrom(e.target.value)}
                    className="min-h-10 w-full rounded-xl border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="wl-period-to"
                    className="mb-1 block text-[11px] font-bold text-foreground"
                  >
                    {t("worklog.periodTo")}
                  </label>
                  <input
                    id="wl-period-to"
                    type="date"
                    value={periodTo}
                    onChange={(e) => setPeriodTo(e.target.value)}
                    className="min-h-10 w-full rounded-xl border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
                  />
                </div>
                <button
                  type="button"
                  disabled={pullingProfit}
                  onClick={() => void handlePullPeriodProfit()}
                  className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-3 text-xs font-extrabold text-white disabled:opacity-60"
                >
                  <DownloadCloud className="size-3.5" />
                  <span>
                    {pullingProfit
                      ? t("worklog.pullingProfit")
                      : t("worklog.pullProfitBtn")}
                  </span>
                </button>
              </div>
              {pulledProfitNote ? (
                <p className="text-[11px] font-bold text-mint-strong">
                  {pulledProfitNote}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="wl-qty"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("worklog.qtyTrips")}
              </label>
              <input
                id="wl-qty"
                type="number"
                step="any"
                min="0.01"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
              />
            </div>

            <div>
              <label
                htmlFor="wl-gross"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {selectedAgreement?.rateType === "PERCENT_PROFIT" ||
                selectedAgreement?.rateType === "HYBRID_RENT_PLUS_SPLIT"
                  ? t("worklog.grossProfit")
                  : t("worklog.grossPkr")}
              </label>
              <input
                id="wl-gross"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder="0"
                value={grossAmount}
                onChange={(e) => setGrossAmount(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
              />
            </div>

            <div>
              <label
                htmlFor="wl-ded"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("worklog.fuelDeduct")}
              </label>
              <input
                id="wl-ded"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={deductionAmount}
                onChange={(e) => setDeductionAmount(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
              />
            </div>
          </div>

          {/* Auto-Calculated Payable Preview */}
          <div className="flex items-center justify-between rounded-2xl border-[1.5px] border-border bg-mint px-4 py-3 text-[#141413]">
            <div>
              <p className="text-xs font-bold">{t("worklog.calculatedPayable")}</p>
              <p className="text-[11px] text-[#141413]/75">
                {selectedAgreement?.profitSharePct
                  ? `${Number(selectedAgreement.profitSharePct)}${t("worklog.splitRateHint")}`
                  : selectedAgreement?.fixedAmount
                    ? `${t("worklog.baseRateHint")} ${formatPKR(selectedAgreement.fixedAmount)}`
                    : t("worklog.directNetHint")}
              </p>
            </div>
            <span
              dir="ltr"
              className="tabular-nums font-display text-xl font-extrabold"
            >
              {formatPKR(calculatedPayable)}
            </span>
          </div>

          {units.length > 0 ? (
            <div className="space-y-2">
              <label
                htmlFor="wl-unit"
                className="block text-xs font-semibold text-foreground"
              >
                {t("worklog.linkUnitLabel")}
              </label>
              <select
                id="wl-unit"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              >
                <option value="">{t("worklog.notLinkedUnit")}</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.title}
                  </option>
                ))}
              </select>

              {unitId &&
              selectedAgreement?.kind !== "FLEET_DRIVER" &&
              selectedAgreement?.kind !== "PARTNER_BRANCH_SPLIT" ? (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={addCostToUnit}
                    onChange={(e) => setAddCostToUnit(e.target.checked)}
                    className="size-4 accent-[#3B5BFF]"
                  />
                  <span>{t("worklog.addCostToUnit")}</span>
                </label>
              ) : null}
            </div>
          ) : null}

          {/* Photo Attachment */}
          <div className="rounded-2xl border-[1.5px] border-dashed border-border/60 bg-secondary/40 p-3">
            {photo ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt="Work proof"
                    className="size-12 rounded-xl border border-border object-cover"
                  />
                  <p className="text-xs font-bold text-mint-strong">
                    {t("worklog.photoReady")} ({photo.sizeKb} KB WebP)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  aria-label="Remove photo"
                  className="flex size-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 text-xs font-bold text-foreground">
                <Camera className="size-4 text-cobalt" />
                <span>
                  {uploading
                    ? t("worklog.compressingPhoto")
                    : t("worklog.attachPhoto")}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoUpload(e)}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          <input
            type="text"
            placeholder={t("common.notesOptional")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
          />

          {!isContributor && canApprove ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-border/30 bg-secondary/50 px-3.5 text-xs font-bold text-foreground">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="size-4 accent-[#3B5BFF]"
              />
              <span>{t("worklog.autoApprove")}</span>
            </label>
          ) : null}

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
              disabled={submitting || uploading}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
            >
              <Check className="size-4" />
              <span>
                {submitting
                  ? t("common.saving")
                  : isContributor
                    ? t("worklog.submitForApproval")
                    : autoApprove
                      ? t("worklog.approveAndSave")
                      : t("worklog.savePending")}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
