"use client";

import * as React from "react";
import { Check, FileText, Handshake, Phone, Plus, Users } from "lucide-react";
import type { PartyType } from "@/generated/prisma/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getPartyTypeLabel } from "@/lib/i18n";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";
import { PartyKhattaSheet } from "@/components/people/party-khatta-sheet";
import { formatPKR, type PartyBalanceItem } from "@/lib/ledger-types";

const PARTY_TYPES: PartyType[] = [
  "CUSTOMER",
  "SUPPLIER",
  "WORKER",
  "PARTNER",
  "DRIVER",
  "LANDLORD",
  "PERSONAL",
];

function AddPartyDrawer({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  isHomeMode,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName: string;
  isHomeMode: boolean;
  onAdded: () => void;
}) {
  const { locale, t } = useLanguage();
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<PartyType>(
    isHomeMode ? "PERSONAL" : "CUSTOMER"
  );
  const [phone, setPhone] = React.useState("");
  const [openingBalance, setOpeningBalance] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg("Enter a party name (at least 2 characters)");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/parties`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          phone: phone.trim() || undefined,
          openingBalance: openingBalance || "0",
          notes: notes.trim() || undefined,
        }),
      });

      const payload = (await res.json()) as {
        data: unknown;
        error: { message: string } | null;
      };

      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create party");
        return;
      }

      setName("");
      setPhone("");
      setOpeningBalance("0");
      setNotes("");
      onAdded();
      onOpenChange(false);
    } catch {
      setErrorMsg("Network error creating party");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full max-w-md border-s-[1.5px] border-border bg-card p-0"
      >
        <SheetHeader className="border-b border-border/15 px-5 pt-5 pb-4 text-start">
          <SheetTitle className="font-display text-xl font-extrabold text-foreground">
            {t("party.addBtn")}
          </SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {isHomeMode ? t("party.addDescHome") : t("party.addDesc")}{" "}
            {workspaceName}.
          </SheetDescription>
        </SheetHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5"
        >
          <div>
            <label
              htmlFor="party-name"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("party.nameLabel")}
            </label>
            <input
              id="party-name"
              type="text"
              placeholder={
                isHomeMode
                  ? t("party.namePlaceholderHome")
                  : t("party.namePlaceholder")
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="party-type"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("party.typeLabel")}
              </label>
              <select
                id="party-type"
                value={type}
                onChange={(e) => setType(e.target.value as PartyType)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground focus:outline-2 focus:outline-cobalt"
              >
                {PARTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {getPartyTypeLabel(locale, pt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="party-phone"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("party.phoneOptional")}
              </label>
              <input
                id="party-phone"
                type="tel"
                placeholder="+92300..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="party-opening"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("party.openingBalance")}
            </label>
            <input
              id="party-opening"
              type="number"
              inputMode="decimal"
              step="any"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 font-display text-sm font-bold text-foreground focus:outline-2 focus:outline-cobalt"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("party.openingHint")}
            </p>
          </div>

          <div>
            <label
              htmlFor="party-notes"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("common.notesOptional")}
            </label>
            <input
              id="party-notes"
              type="text"
              placeholder={t("party.notesPlaceholder")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
            />
          </div>

          {errorMsg ? (
            <p className="text-sm font-semibold text-coral-strong" role="alert">
              {errorMsg}
            </p>
          ) : null}

          <div className="mt-auto flex items-center justify-end gap-2 pt-3">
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
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
            >
              <Check className="size-4" />
              <span>{submitting ? t("common.saving") : t("party.saveBtn")}</span>
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function PartiesDirectory() {
  const { activeWorkspace, openQuickAdd, dataRevision, bumpDataRevision } =
    useWorkspace();
  const { locale, t } = useLanguage();
  const [typeFilter, setTypeFilter] = React.useState<PartyType | "ALL">("ALL");
  const [parties, setParties] = React.useState<PartyBalanceItem[]>([]);
  const [canManageParties, setCanManageParties] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [khattaPartyId, setKhattaPartyId] = React.useState<string | null>(null);

  const workspaceId = activeWorkspace?.id ?? null;
  const fetchKey = workspaceId
    ? `${workspaceId}:${typeFilter}:${dataRevision}`
    : null;

  React.useEffect(() => {
    if (!workspaceId || !fetchKey) return;
    let cancelled = false;
    const query = typeFilter === "ALL" ? "" : `?type=${typeFilter}`;

    fetch(`/api/v1/workspaces/${workspaceId}/parties${query}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: PartyBalanceItem[] | null;
          error: { message: string } | null;
          meta?: { canManageParties?: boolean };
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load parties");
          setLoadedKey(fetchKey);
          return;
        }
        setErrorMsg(null);
        setParties(payload.data);
        setCanManageParties(Boolean(payload.meta?.canManageParties));
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error loading parties");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, typeFilter, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  if (!activeWorkspace) return null;

  const isHomeMode = getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha;
  const filterTypes: PartyType[] = isHomeMode
    ? ["PERSONAL", "LANDLORD", "SUPPLIER"]
    : PARTY_TYPES.slice(0, 5);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter("ALL")}
            className={`bento-press min-h-10 cursor-pointer rounded-full border-[1.5px] px-3 text-xs font-bold ${
              typeFilter === "ALL"
                ? "bento-pill border-border bg-mint text-[#141413]"
                : "border-border/30 bg-secondary text-foreground"
            }`}
          >
            {t("common.all")}
          </button>
          {filterTypes.map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => setTypeFilter(pt)}
              className={`bento-press min-h-10 cursor-pointer rounded-full border-[1.5px] px-3 text-xs font-bold ${
                typeFilter === pt
                  ? "bento-pill border-border bg-mint text-[#141413]"
                  : "border-border/30 bg-secondary text-foreground"
              }`}
            >
              {getPartyTypeLabel(locale, pt)}
            </button>
          ))}
        </div>

        {canManageParties ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-bold text-white hover:bg-cobalt/90"
          >
            <Plus className="size-4" />
            <span>{t("party.addBtn")}</span>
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

      <section className="bento-card overflow-hidden">
        <div className="flex items-center justify-between border-b-[1.5px] border-border/15 bg-secondary/50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-foreground" />
            <h2 className="font-display text-sm font-extrabold text-foreground">
              {t("party.listHeader")}
            </h2>
          </div>
          <span className="tabular-nums rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-bold text-foreground">
            {parties.length} {t("party.totalSuffix")}
          </span>
        </div>

        {loading && parties.length === 0 ? (
          <div className="space-y-3 p-5">
            <div className="h-16 animate-pulse rounded-xl bg-secondary" />
            <div className="h-16 animate-pulse rounded-xl bg-secondary" />
          </div>
        ) : parties.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-display text-base font-bold text-foreground">
              {t("party.emptyTitle")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isHomeMode ? t("party.emptyDescHome") : t("party.emptyDesc")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/15">
            {parties.map((party) => {
              const bal = Number(party.currentBalance);
              const statusLabel =
                bal > 0
                  ? t("dash.toReceive")
                  : bal < 0
                    ? t("dash.toPay")
                    : t("common.settled");

              return (
                <div
                  key={party.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setKhattaPartyId(party.id)}
                        className="cursor-pointer text-start font-display text-base font-extrabold text-foreground underline-offset-2 hover:text-cobalt hover:underline"
                      >
                        {party.name}
                      </button>
                      <span className="rounded-full border border-border/40 bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                        {getPartyTypeLabel(locale, party.type)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {party.phone ? (
                        <span className="tabular-nums inline-flex items-center gap-1">
                          <Phone className="size-3.5" />
                          <span dir="ltr">{party.phone}</span>
                        </span>
                      ) : null}
                      {party.notes ? <span>{party.notes}</span> : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="text-end">
                      <span
                        className={`inline-block rounded-full border border-border px-2.5 py-0.5 text-[10px] font-bold ${
                          bal > 0
                            ? "bg-mint text-[#141413]"
                            : bal < 0
                              ? "bg-coral text-white"
                              : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {statusLabel}
                      </span>
                      <p
                        dir="ltr"
                        className={`tabular-nums mt-1 font-display text-base font-extrabold ${
                          bal > 0
                            ? "text-mint-strong"
                            : bal < 0
                              ? "text-coral-strong dark:text-coral"
                              : "text-muted-foreground"
                        }`}
                      >
                        {formatPKR(Math.abs(bal))}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setKhattaPartyId(party.id)}
                      className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border bg-secondary px-3 text-xs font-bold text-foreground hover:bg-mint/30"
                    >
                      <FileText className="size-3.5 text-cobalt" />
                      <span>{t("khatta.button")}</span>
                    </button>

                    {bal !== 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          openQuickAdd({
                            action: "settle-due",
                            partyId: party.id,
                            amount: Math.abs(bal).toFixed(2),
                            title: `Settle ${party.name}`,
                            settleDirection: bal > 0 ? "receive" : "pay",
                          })
                        }
                        className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
                      >
                        <Handshake className="size-4" />
                        <span>{t("dash.settle")}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <AddPartyDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        workspaceId={activeWorkspace.id}
        workspaceName={activeWorkspace.name}
        isHomeMode={isHomeMode}
        onAdded={bumpDataRevision}
      />

      <PartyKhattaSheet
        workspaceId={activeWorkspace.id}
        partyId={khattaPartyId}
        onClose={() => setKhattaPartyId(null)}
      />
    </div>
  );
}
