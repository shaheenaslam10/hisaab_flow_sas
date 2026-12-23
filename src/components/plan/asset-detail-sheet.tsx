"use client";

import * as React from "react";
import {
  Building2,
  CalendarClock,
  Camera,
  Check,
  Plus,
  Wrench,
  X,
} from "lucide-react";
import type { AssetEventType } from "@/generated/prisma/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { compressImageToWebP } from "@/lib/image-compress";
import { useLanguage } from "@/components/shell/language-context";
import { getAssetEventTypeLabel, getAssetTypeLabel } from "@/lib/i18n";
import {
  formatPKR,
  formatShortDate,
  type PartyBalanceItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { AssetLeaseDetailItem } from "@/lib/plan-types";

const EVENT_TYPES: AssetEventType[] = [
  "MAINTENANCE",
  "THEKEDAR_RENEWAL",
  "RENT_PAYMENT",
  "PAGRI_DEPOSIT",
  "INSPECTION",
  "OTHER",
];

export function AssetDetailSheet({
  assetId,
  workspaceId,
  wallets,
  parties,
  onClose,
  onMutated,
}: {
  assetId: string | null;
  workspaceId: string;
  wallets: WalletBalanceItem[];
  parties: PartyBalanceItem[];
  onClose: () => void;
  onMutated: () => void;
}) {
  const { locale, t } = useLanguage();
  const [asset, setAsset] = React.useState<AssetLeaseDetailItem | null>(null);
  const [canManage, setCanManage] = React.useState(false);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [showEventForm, setShowEventForm] = React.useState(false);
  const [eventType, setEventType] = React.useState<AssetEventType>("MAINTENANCE");
  const [title, setTitle] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [walletId, setWalletId] = React.useState("");
  const [partyId, setPartyId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [uploadingPhoto, setUploadingPhoto] = React.useState(false);
  const [photo, setPhoto] = React.useState<{
    id: string;
    url: string;
    sizeKb: number;
  } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const defaultWalletId =
    wallets.find((w) => !w.isExternalCustodian)?.id ?? wallets[0]?.id ?? "";

  const fetchKey = assetId ? `${workspaceId}:${assetId}:${reloadTick}` : null;

  React.useEffect(() => {
    if (!assetId || !fetchKey) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/assets/${assetId}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: AssetLeaseDetailItem | null;
          error: { message: string } | null;
          meta?: { canManageAssets?: boolean };
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load asset details");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setAsset(payload.data);
        setCanManage(Boolean(payload.meta?.canManageAssets));
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading asset details");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, assetId, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey && !asset;

  const handlePhotoUpload = async (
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
      formData.append("entityType", "ASSET_EVENT");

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
      setUploadingPhoto(false);
    }
  };

  const handleRecordEvent = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!asset) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const amtNum = Number(amount) || 0;
      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/assets/${asset.id}/events`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType,
            title: title.trim() || getAssetEventTypeLabel(locale, eventType),
            amount: amtNum.toFixed(2),
            walletId: amtNum > 0 ? walletId || defaultWalletId || null : null,
            partyId: partyId || null,
            notes: notes.trim() || null,
            attachmentId: photo?.id,
          }),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not record event");
        return;
      }
      setTitle("");
      setAmount("");
      setNotes("");
      setPhoto(null);
      setShowEventForm(false);
      setReloadTick((t) => t + 1);
      onMutated();
    } catch {
      setErrorMsg("Network error recording event");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open={Boolean(assetId)}
      onOpenChange={(open) => {
        if (!open) {
          setAsset(null);
          setShowEventForm(false);
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        className="w-full max-w-xl overflow-y-auto border-s-[1.5px] border-border bg-card p-0"
      >
        {loading || !asset ? (
          <div className="space-y-4 p-6">
            <div className="h-8 w-52 animate-pulse rounded-xl bg-secondary" />
            <div className="h-32 animate-pulse rounded-2xl bg-secondary" />
          </div>
        ) : (
          <>
            <SheetHeader className="border-b-[1.5px] border-border/15 bg-secondary/40 px-5 pt-5 pb-4 text-start">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-mint px-2.5 py-0.5 text-xs font-bold text-[#141413]">
                  <Building2 className="size-3" />
                  <span>{getAssetTypeLabel(locale, asset.assetType)}</span>
                </span>
                {asset.maintenanceCycleMonths ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border/40 bg-card px-2.5 py-0.5 text-xs font-bold text-foreground">
                    <Wrench className="size-3" />
                    <span>
                      {t("asset.everyMonthsPrefix")}{" "}
                      {asset.maintenanceCycleMonths} {t("asset.monthsSuffix")}
                    </span>
                  </span>
                ) : null}
              </div>
              <SheetTitle className="mt-1 font-display text-xl font-extrabold text-foreground">
                {asset.name}
              </SheetTitle>
              {asset.notes ? (
                <SheetDescription className="text-sm text-muted-foreground">
                  {asset.notes}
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

              {/* Per-Vehicle P&L Card (Sprint 13) */}
              {asset.assetType === "VEHICLE" && asset.vehiclePnl ? (() => {
                const pnl = asset.vehiclePnl;
                const netNum = Number(pnl.netVehicleProfit);
                return (
                  <section className="rounded-2xl border-[1.5px] border-border bg-card p-4 shadow-[2px_2px_0px_var(--hf-shadow)] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-extrabold text-foreground">
                        {t("veh.pnlTitle")}
                      </h3>
                      <span
                        dir="ltr"
                        className={`tabular-nums rounded-full border border-border px-2.5 py-0.5 font-display text-xs font-extrabold ${
                          netNum >= 0
                            ? "bg-mint text-[#141413]"
                            : "bg-coral text-white"
                        }`}
                      >
                        {formatPKR(pnl.netVehicleProfit)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl border border-border/30 bg-mint/25 p-2.5">
                        <span className="block text-[10px] font-bold text-muted-foreground">
                          {t("veh.driverIncome")}
                        </span>
                        <strong
                          dir="ltr"
                          className="tabular-nums mt-0.5 block font-display text-sm font-extrabold text-foreground"
                        >
                          {formatPKR(pnl.driverIncomeTotal)}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-border/30 bg-coral/15 p-2.5">
                        <span className="block text-[10px] font-bold text-muted-foreground">
                          {t("veh.expenses")}
                        </span>
                        <strong
                          dir="ltr"
                          className="tabular-nums mt-0.5 block font-display text-sm font-extrabold text-coral-strong dark:text-coral"
                        >
                          {formatPKR(pnl.vehicleExpenseTotal)}
                        </strong>
                      </div>
                      <div className="rounded-xl border border-border bg-secondary/70 p-2.5">
                        <span className="block text-[10px] font-bold text-muted-foreground">
                          {t("veh.netProfit")}
                        </span>
                        <strong
                          dir="ltr"
                          className={`tabular-nums mt-0.5 block font-display text-sm font-extrabold ${
                            netNum >= 0 ? "text-mint-strong" : "text-coral-strong"
                          }`}
                        >
                          {formatPKR(pnl.netVehicleProfit)}
                        </strong>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-border/15 pt-2.5">
                      <p className="text-[11px] font-extrabold text-muted-foreground">
                        {t("veh.linkedDrivers")} ({pnl.linkedAgreements.length})
                      </p>
                      {pnl.linkedAgreements.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t("veh.noDriversLinked")}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {pnl.linkedAgreements.map((ag) => (
                            <div
                              key={ag.agreementId}
                              className="flex items-center justify-between gap-2 rounded-xl bg-secondary/50 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-bold text-foreground">
                                  {ag.partyName} — {ag.title}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {ag.settlementCycle} · {ag.approvedLogCount} log
                                  {ag.approvedLogCount === 1 ? "" : "s"}
                                </p>
                              </div>
                              <span
                                dir="ltr"
                                className="tabular-nums shrink-0 font-display font-extrabold text-mint-strong"
                              >
                                {formatPKR(ag.driverIncome)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })() : null}

              {/* Key Asset Metrics */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {Number(asset.depositAmount) > 0 ? (
                  <div className="rounded-xl border-[1.5px] border-border bg-mint/30 p-3 dark:bg-mint/15">
                    <p className="text-[11px] font-bold text-foreground/80">
                      {asset.depositLabel ?? t("plan.depositFallback")}
                    </p>
                    <p
                      dir="ltr"
                      className="tabular-nums mt-0.5 text-start font-display text-lg font-extrabold text-foreground"
                    >
                      {formatPKR(asset.depositAmount)}
                    </p>
                  </div>
                ) : null}

                {asset.monthlyRent ? (
                  <div className="rounded-xl border-[1.5px] border-border/30 bg-secondary/50 p-3">
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      {t("asset.monthlyRent")}
                    </p>
                    <p
                      dir="ltr"
                      className="tabular-nums mt-0.5 text-start font-display text-lg font-extrabold text-foreground"
                    >
                      {formatPKR(asset.monthlyRent)}
                    </p>
                  </div>
                ) : null}

                <div className="rounded-xl border-[1.5px] border-border/30 bg-secondary/50 p-3">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    {t("asset.loggedEventsTotal")}
                  </p>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-0.5 text-start font-display text-lg font-extrabold text-foreground"
                  >
                    {formatPKR(asset.totalUpkeepSpent)}
                  </p>
                </div>
              </div>

              {asset.nextMaintenanceDueAt ? (
                <div
                  className={`flex items-center justify-between rounded-xl border-[1.5px] px-3.5 py-2.5 text-xs font-bold ${
                    asset.isMaintenanceDueSoon
                      ? "border-border bg-coral/15 text-coral-strong dark:text-coral"
                      : "border-border/30 bg-secondary/50 text-foreground"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="size-4" />
                    <span>{t("asset.nextMaintDue")}</span>
                  </span>
                  <span>
                    {new Intl.DateTimeFormat(locale === "ur" ? "ur-PK" : "en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    }).format(new Date(asset.nextMaintenanceDueAt))}
                  </span>
                </div>
              ) : null}

              {canManage ? (
                <button
                  type="button"
                  onClick={() => setShowEventForm((v) => !v)}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
                >
                  <Plus className="size-4" />
                  <span>{t("asset.logEventBtn")}</span>
                </button>
              ) : null}

              {showEventForm ? (
                <form
                  onSubmit={handleRecordEvent}
                  className="space-y-3 rounded-2xl border-[1.5px] border-border bg-secondary/50 p-4"
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <select
                      aria-label="Event type"
                      value={eventType}
                      onChange={(e) =>
                        setEventType(e.target.value as AssetEventType)
                      }
                      className="min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-semibold text-foreground"
                    >
                      {EVENT_TYPES.map((et) => (
                        <option key={et} value={et}>
                          {getAssetEventTypeLabel(locale, et)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      placeholder={t("common.amountPkr")}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-bold text-foreground"
                    />
                  </div>

                  <input
                    type="text"
                    placeholder={t("asset.eventTitlePlaceholder")}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    required
                  />

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <select
                      aria-label="Wallet paying event"
                      value={walletId || defaultWalletId}
                      onChange={(e) => setWalletId(e.target.value)}
                      className="min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    >
                      <option value="">{t("asset.noWalletDeduction")}</option>
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {t("asset.payVia")} {w.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Related party"
                      value={partyId}
                      onChange={(e) => setPartyId(e.target.value)}
                      className="min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                    >
                      <option value="">{t("asset.partyOptional")}</option>
                      {parties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rounded-xl border border-dashed border-border/60 bg-card p-2.5">
                    {photo ? (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.url}
                            alt="Event receipt"
                            className="size-11 rounded-lg border border-border object-cover"
                          />
                          <span className="text-xs font-bold text-mint-strong">
                            {t("asset.receiptReady")} ({photo.sizeKb} KB)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPhoto(null)}
                          className="cursor-pointer p-1 text-foreground"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex min-h-10 cursor-pointer items-center justify-center gap-2 text-xs font-bold text-foreground">
                        <Camera className="size-4 text-cobalt" />
                        <span>
                          {uploadingPhoto
                            ? t("asset.compressingPhoto")
                            : t("asset.attachPhoto")}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => void handlePhotoUpload(e)}
                          disabled={uploadingPhoto}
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
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                  />

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEventForm(false)}
                      className="min-h-10 cursor-pointer rounded-xl px-3 text-xs font-semibold text-muted-foreground"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || uploadingPhoto}
                      className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
                    >
                      <Check className="size-4" />
                      <span>
                        {submitting ? t("common.saving") : t("asset.saveEvent")}
                      </span>
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Asset Event Timeline */}
              <div>
                <h3 className="font-display text-sm font-extrabold text-foreground">
                  {t("asset.timelineTitle")} ({asset.events.length})
                </h3>
                {asset.events.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-border/20 bg-secondary/40 p-3 text-xs text-muted-foreground">
                    {t("asset.noEvents")}
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    {asset.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl border-[1.5px] border-border/30 bg-background p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-block rounded-md bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                              {getAssetEventTypeLabel(locale, ev.eventType)}
                            </span>
                            <p className="mt-1 font-display text-sm font-bold text-foreground">
                              {ev.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {formatShortDate(ev.occurredAt)}
                              {ev.walletName
                                ? ` — ${t("asset.via")} ${ev.walletName}`
                                : ""}
                            </p>
                          </div>
                          {Number(ev.amount) > 0 ? (
                            <span
                              dir="ltr"
                              className="tabular-nums shrink-0 font-display text-sm font-extrabold text-foreground"
                            >
                              {formatPKR(ev.amount)}
                            </span>
                          ) : null}
                        </div>

                        {ev.notes ? (
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            {ev.notes}
                          </p>
                        ) : null}

                        {ev.photoUrls.length > 0 ? (
                          <div className="mt-2 flex gap-2 overflow-x-auto">
                            {ev.photoUrls.map((url) => (
                              <a
                                key={url}
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="shrink-0 overflow-hidden rounded-lg border border-border"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={url}
                                  alt={ev.title}
                                  className="h-16 w-20 object-cover"
                                />
                              </a>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
