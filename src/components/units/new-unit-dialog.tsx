"use client";

import * as React from "react";
import { Camera, Check, Plus, X } from "lucide-react";
import type { UnitMode } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { compressImageToWebP } from "@/lib/image-compress";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getUnitModeLabel } from "@/lib/i18n";
import type { PartyBalanceItem, WalletBalanceItem } from "@/lib/ledger-types";

const UNIT_MODES: UnitMode[] = [
  "REFURBISH",
  "STOCK",
  "PASS_THROUGH",
  "MANUFACTURED",
  "RAW_MATERIAL",
];

export function NewUnitDialog({
  open,
  onOpenChange,
  workspaceId,
  wallets,
  parties,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  wallets: WalletBalanceItem[];
  parties: PartyBalanceItem[];
  onCreated: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const { locale, t } = useLanguage();
  const isFurnitureOrWorkshop =
    activeWorkspace?.template === "FURNITURE_SHOP" ||
    activeWorkspace?.template === "WORKSHOP_FLEET";
  const [mode, setMode] = React.useState<UnitMode>(
    isFurnitureOrWorkshop ? "REFURBISH" : "STOCK"
  );
  const [code, setCode] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [quantity, setQuantity] = React.useState("1");
  const [unitOfMeasure, setUnitOfMeasure] = React.useState("pcs");
  const [lowStockThreshold, setLowStockThreshold] = React.useState("");
  const [expectedSalePrice, setExpectedSalePrice] = React.useState("");
  const [supplierPartyId, setSupplierPartyId] = React.useState("");
  const [customerPartyId, setCustomerPartyId] = React.useState("");

  // Optional initial purchase / pass-through source cost
  const [initialAmount, setInitialAmount] = React.useState("");
  const [paySource, setPaySource] = React.useState<"wallet" | "credit">("wallet");
  const [paidByWalletId, setPaidByWalletId] = React.useState("");

  // Compressed photo upload
  const [uploadingPhoto, setUploadingPhoto] = React.useState(false);
  const [uploadedAttachment, setUploadedAttachment] = React.useState<{
    id: string;
    url: string;
    sizeKb: number;
  } | null>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const defaultWalletId =
    wallets.find((w) => !w.isExternalCustodian)?.id ?? wallets[0]?.id ?? "";

  const handlePhotoChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file);
      const formData = new FormData();
      formData.append("file", compressed);
      formData.append("entityType", "UNIT");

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
      setUploadedAttachment({
        id: payload.data.id,
        url: payload.data.url,
        sizeKb: Math.max(1, Math.round(payload.data.sizeBytes / 1024)),
      });
    } catch {
      setErrorMsg("Could not compress or upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 2) {
      setErrorMsg("Enter a title (at least 2 characters)");
      return;
    }

    const parsedInit = Number(initialAmount) || 0;
    const isPassThrough = mode === "PASS_THROUGH";
    const effectivePaySource = isPassThrough ? "credit" : paySource;

    if (parsedInit > 0 && effectivePaySource === "credit" && !supplierPartyId) {
      setErrorMsg("Select a Supplier / Source Shop for credit or pass-through cost");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resolvedWalletId = paidByWalletId || defaultWalletId;
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/units`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim() || undefined,
          title: title.trim(),
          description: description.trim() || null,
          mode,
          quantity: quantity || "1",
          unitOfMeasure: unitOfMeasure.trim() || "pcs",
          lowStockThreshold: lowStockThreshold.trim() || null,
          expectedSalePrice: expectedSalePrice.trim() || null,
          supplierPartyId: supplierPartyId || null,
          customerPartyId: customerPartyId || null,
          attachmentId: uploadedAttachment?.id,
          ...(parsedInit > 0
            ? {
                initialCost: {
                  costType: isPassThrough ? "PASS_THROUGH_SOURCE" : "PURCHASE",
                  label: isPassThrough
                    ? "Pass-through supplier booking"
                    : "Initial purchase cost",
                  amount: parsedInit.toFixed(2),
                  paidByWalletId:
                    effectivePaySource === "wallet" && resolvedWalletId
                      ? resolvedWalletId
                      : null,
                  partyId:
                    effectivePaySource === "credit" ? supplierPartyId : null,
                },
              }
            : {}),
        }),
      });

      const payload = (await res.json()) as {
        data: unknown;
        error: { message: string } | null;
      };

      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create unit");
        return;
      }

      setCode("");
      setTitle("");
      setDescription("");
      setQuantity("1");
      setUnitOfMeasure("pcs");
      setLowStockThreshold("");
      setExpectedSalePrice("");
      setInitialAmount("");
      setUploadedAttachment(null);
      onCreated();
      onOpenChange(false);
    } catch {
      setErrorMsg("Network error creating unit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-h-[90vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {t("units.newDialogTitle")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("units.newDialogDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          {/* Mode Selector */}
          <div>
            <p className="mb-1.5 text-sm font-semibold text-foreground">
              {t("units.modeLabel")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {UNIT_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    if (m === "RAW_MATERIAL") {
                      setUnitOfMeasure("kg");
                    } else if (unitOfMeasure === "kg") {
                      setUnitOfMeasure("pcs");
                    }
                    if (m === "PASS_THROUGH") {
                      setPaySource("credit");
                    }
                  }}
                  className={`bento-press min-h-10 cursor-pointer rounded-xl border-[1.5px] px-3 text-xs font-bold ${
                    mode === m
                      ? "bento-pill border-border bg-mint text-[#141413]"
                      : "border-border/30 bg-secondary text-foreground"
                  }`}
                >
                  {getUnitModeLabel(locale, m)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="nu-title"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("units.titleLabel")}
              </label>
              <input
                id="nu-title"
                type="text"
                placeholder={
                  isFurnitureOrWorkshop
                    ? t("units.titlePlaceholder")
                    : t("units.retailTitlePlaceholder")
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                required
              />
            </div>
            <div>
              <label
                htmlFor="nu-code"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("units.tagOptional")}
              </label>
              <input
                id="nu-code"
                type="text"
                placeholder={t("units.tagAuto")}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold uppercase text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>
          </div>

          {/* Photo Upload (Auto WebP <400KB) */}
          <div className="rounded-2xl border-[1.5px] border-dashed border-border/60 bg-secondary/40 p-3.5">
            {uploadedAttachment ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadedAttachment.url}
                    alt="Uploaded unit preview"
                    className="size-14 rounded-xl border border-border object-cover"
                  />
                  <div>
                    <p className="flex items-center gap-1 text-xs font-bold text-mint-strong">
                      <Check className="size-3.5" />
                      <span>
                        {t("worklog.photoReady")} ({uploadedAttachment.sizeKb} KB
                        WebP)
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {t("units.attachedOnSave")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadedAttachment(null)}
                  aria-label="Remove photo"
                  className="flex size-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 text-xs font-bold text-foreground">
                <Camera className="size-4 text-cobalt" />
                <span>
                  {uploadingPhoto
                    ? t("units.compressingUpload")
                    : t("units.snapCoverPhoto")}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoChange(e)}
                  disabled={uploadingPhoto}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="nu-qty"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("units.qty")}
              </label>
              <input
                id="nu-qty"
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
                htmlFor="nu-uom"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("units.unitMeasure")}
              </label>
              <input
                id="nu-uom"
                type="text"
                value={unitOfMeasure}
                onChange={(e) => setUnitOfMeasure(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor="nu-low"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("units.lowAlert")}
              </label>
              <input
                id="nu-low"
                type="number"
                step="any"
                placeholder={t("common.optional")}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              />
            </div>
          </div>

          {/* Expected Price & Parties */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {mode !== "RAW_MATERIAL" ? (
              <div>
                <label
                  htmlFor="nu-sale"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  {t("units.expectedSalePrice")}
                </label>
                <input
                  id="nu-sale"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  placeholder={t("common.optional")}
                  value={expectedSalePrice}
                  onChange={(e) => setExpectedSalePrice(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor="nu-supplier"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {mode === "PASS_THROUGH"
                  ? t("units.sourceShopSupplier")
                  : t("units.supplierOptional")}
              </label>
              <select
                id="nu-supplier"
                value={supplierPartyId}
                onChange={(e) => setSupplierPartyId(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              >
                <option value="">{t("common.none")}</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {mode === "PASS_THROUGH" ? (
            <div>
              <label
                htmlFor="nu-customer"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {t("units.customerBookingFor")}
              </label>
              <select
                id="nu-customer"
                value={customerPartyId}
                onChange={(e) => setCustomerPartyId(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
              >
                <option value="">{t("units.selectCustomerOptional")}</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Optional Initial Purchase / Source Cost */}
          <div className="space-y-3 rounded-2xl border-[1.5px] border-border/30 bg-secondary/45 p-3.5">
            <p className="text-xs font-extrabold text-foreground">
              {mode === "PASS_THROUGH"
                ? t("units.passThroughCostTitle")
                : t("units.initialCostTitle")}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder={t("units.costAmountPlaceholder")}
                value={initialAmount}
                onChange={(e) => setInitialAmount(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
              />

              {mode !== "PASS_THROUGH" ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaySource("wallet")}
                    className={`min-h-11 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                      paySource === "wallet"
                        ? "border-border bg-cobalt text-white"
                        : "border-border/30 bg-card text-foreground"
                    }`}
                  >
                    {t("units.paidCash")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaySource("credit")}
                    className={`min-h-11 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                      paySource === "credit"
                        ? "border-border bg-coral text-white"
                        : "border-border/30 bg-card text-foreground"
                    }`}
                  >
                    {t("units.onCredit")}
                  </button>
                </div>
              ) : null}
            </div>

            {mode !== "PASS_THROUGH" && paySource === "wallet" && wallets.length > 0 ? (
              <select
                aria-label="Wallet paying initial cost"
                value={paidByWalletId || defaultWalletId}
                onChange={(e) => setPaidByWalletId(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {t("units.paidByPrefix")} {w.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="nu-desc"
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              {t("units.notesDetails")}
            </label>
            <input
              id="nu-desc"
              type="text"
              placeholder={t("units.notesPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
            />
          </div>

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
              disabled={submitting || uploadingPhoto}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
            >
              <Plus className="size-4" />
              <span>
                {submitting ? t("common.creating") : t("units.createUnitBtn")}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
