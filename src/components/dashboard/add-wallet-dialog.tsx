"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import type { WalletType } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";
import { getWalletTypeLabel } from "@/lib/i18n";

const WALLET_TYPES: WalletType[] = [
  "CASH_HAND",
  "SHOP_TILL",
  "BANK",
  "MOBILE_WALLET",
  "CUSTODIAN_EXTERNAL",
];

export function AddWalletDialog({
  open,
  onOpenChange,
  workspaceId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  onCreated: () => void;
}) {
  const { locale, t } = useLanguage();
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<WalletType>("CASH_HAND");
  const [openingBalance, setOpeningBalance] = React.useState("0");
  const [isExternalCustodian, setIsExternalCustodian] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg("Enter a wallet name (at least 2 characters)");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/wallets`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          openingBalance: openingBalance || "0",
          isExternalCustodian:
            type === "CUSTODIAN_EXTERNAL" || isExternalCustodian,
        }),
      });

      const payload = (await res.json()) as {
        data: unknown;
        error: { message: string } | null;
      };

      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not add wallet");
        return;
      }

      setName("");
      setOpeningBalance("0");
      setIsExternalCustodian(false);
      onCreated();
      onOpenChange(false);
    } catch {
      setErrorMsg("Network error creating wallet");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {t("wallet.addTitle")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("wallet.addDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div>
            <label
              htmlFor="wallet-name"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("wallet.nameLabel")}
            </label>
            <input
              id="wallet-name"
              type="text"
              placeholder={t("wallet.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="wallet-type"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("wallet.typeLabel")}
              </label>
              <select
                id="wallet-type"
                value={type}
                onChange={(e) => {
                  const next = e.target.value as WalletType;
                  setType(next);
                  if (next === "CUSTODIAN_EXTERNAL") {
                    setIsExternalCustodian(true);
                  }
                }}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-medium text-foreground focus:outline-2 focus:outline-cobalt"
              >
                {WALLET_TYPES.map((wt) => (
                  <option key={wt} value={wt}>
                    {getWalletTypeLabel(locale, wt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="wallet-opening"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("wallet.openingBalance")}
              </label>
              <input
                id="wallet-opening"
                type="number"
                inputMode="decimal"
                step="any"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 font-display text-sm font-bold text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>
          </div>

          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border-[1.5px] border-border bg-secondary/60 px-3.5 py-2.5">
            <div>
              <span className="block text-sm font-bold text-foreground">
                {t("wallet.externalCustodian")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t("wallet.externalCustodianDesc")}
              </span>
            </div>
            <input
              type="checkbox"
              checked={type === "CUSTODIAN_EXTERNAL" || isExternalCustodian}
              onChange={(e) => setIsExternalCustodian(e.target.checked)}
              className="size-5 accent-[#3B5BFF]"
            />
          </label>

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
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
            >
              <Plus className="size-4" />
              <span>{submitting ? t("common.adding") : t("wallet.addTitle")}</span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
