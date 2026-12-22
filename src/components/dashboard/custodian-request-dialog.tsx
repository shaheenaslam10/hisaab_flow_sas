"use client";

import * as React from "react";
import { ArrowLeftRight, CheckCircle2, Send, Store } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";

export type CustodianRequestMode = "CASH_HANDOFF" | "SUPPLIER_PAYOUT";

interface CustodianTargetsPayload {
  myWallets: Array<{ id: string; name: string; type: string }>;
  shopWallets: Array<{ id: string; name: string; type: string }>;
  suppliers: Array<{ id: string; name: string }>;
}

function CustodianRequestBody({
  initialMode,
  workspaceId,
  workspaceName,
  onClose,
  onSubmitted,
}: {
  initialMode: CustodianRequestMode;
  workspaceId: string;
  workspaceName: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = React.useState<CustodianRequestMode>(initialMode);
  const [targets, setTargets] = React.useState<CustodianTargetsPayload | null>(null);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = React.useState<string | null>(null);

  const [fromWalletId, setFromWalletId] = React.useState("");
  const [toWalletId, setToWalletId] = React.useState("");
  const [supplierPartyId, setSupplierPartyId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/custodian-targets`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: CustodianTargetsPayload | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setErrorMsg(payload.error?.message ?? "Could not load targets");
          setLoadedWorkspaceId(workspaceId);
          return;
        }
        setTargets(payload.data);
        setFromWalletId((prev) => prev || payload.data!.myWallets[0]?.id || "");
        setToWalletId((prev) => prev || payload.data!.shopWallets[0]?.id || "");
        setSupplierPartyId(
          (prev) => prev || payload.data!.suppliers[0]?.id || ""
        );
        setLoadedWorkspaceId(workspaceId);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg("Network error loading shop targets");
          setLoadedWorkspaceId(workspaceId);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const loadingTargets = loadedWorkspaceId !== workspaceId;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSubmittedNotice(false);

    if (!fromWalletId) {
      setErrorMsg(t("custReq.errNoWallet"));
      return;
    }
    if (mode === "CASH_HANDOFF" && !toWalletId) {
      setErrorMsg(t("custReq.errNoShopWallet"));
      return;
    }
    if (mode === "SUPPLIER_PAYOUT" && !supplierPartyId) {
      setErrorMsg(t("custReq.errNoSupplier"));
      return;
    }

    setSubmitting(true);
    try {
      const body =
        mode === "CASH_HANDOFF"
          ? {
              mode,
              fromWalletId,
              toWalletId,
              amount,
              title: title.trim() || undefined,
              notes: notes.trim() || null,
            }
          : {
              mode,
              fromWalletId,
              supplierPartyId,
              amount,
              title: title.trim() || undefined,
              notes: notes.trim() || null,
            };

      const res = await fetch(
        `/api/v1/workspaces/${workspaceId}/custodian-requests`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );

      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not submit request");
        return;
      }

      setAmount("");
      setTitle("");
      setNotes("");
      setSubmittedNotice(true);
      onSubmitted();
      setTimeout(() => {
        onClose();
      }, 900);
    } catch {
      setErrorMsg("Network error submitting request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <DialogHeader className="text-start">
        <DialogTitle className="font-display text-xl font-extrabold text-foreground">
          {mode === "CASH_HANDOFF"
            ? t("custReq.handoffTitle")
            : t("custReq.supplierTitle")}
        </DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          {workspaceName} — {t("custReq.pendingNote")}
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            setMode("CASH_HANDOFF");
            setErrorMsg(null);
          }}
          className={`bento-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-3 text-xs font-extrabold ${
            mode === "CASH_HANDOFF"
              ? "bento-pill border-border bg-mint text-[#141413]"
              : "border-border/30 bg-secondary text-foreground"
          }`}
        >
          <ArrowLeftRight className="size-4 shrink-0" />
          <span>{t("custReq.handoffBtn")}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("SUPPLIER_PAYOUT");
            setErrorMsg(null);
          }}
          className={`bento-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-3 text-xs font-extrabold ${
            mode === "SUPPLIER_PAYOUT"
              ? "bento-pill border-border bg-mint text-[#141413]"
              : "border-border/30 bg-secondary text-foreground"
          }`}
        >
          <Store className="size-4 shrink-0" />
          <span>{t("custReq.supplierBtn")}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 space-y-4">
        {submittedNotice ? (
          <div className="flex items-center gap-2 rounded-xl border-[1.5px] border-border bg-mint px-3.5 py-2.5 text-xs font-bold text-[#141413]">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{t("custReq.submittedSuccess")}</span>
          </div>
        ) : null}

        {errorMsg ? (
          <p
            role="alert"
            className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
          >
            {errorMsg}
          </p>
        ) : null}

        <div>
          <label
            htmlFor="cust-from-wallet"
            className="mb-1.5 block text-xs font-bold text-foreground"
          >
            {t("custReq.fromMyWallet")}
          </label>
          <select
            id="cust-from-wallet"
            value={fromWalletId}
            onChange={(e) => setFromWalletId(e.target.value)}
            disabled={loadingTargets}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
            required
          >
            {(targets?.myWallets ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>

        {mode === "CASH_HANDOFF" ? (
          <div>
            <label
              htmlFor="cust-shop-wallet"
              className="mb-1.5 block text-xs font-bold text-foreground"
            >
              {t("custReq.toShopWallet")}
            </label>
            <select
              id="cust-shop-wallet"
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value)}
              disabled={loadingTargets}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              required
            >
              {(targets?.shopWallets ?? []).length === 0 ? (
                <option value="">{t("custReq.noShopWallets")}</option>
              ) : (
                (targets?.shopWallets ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))
              )}
            </select>
          </div>
        ) : (
          <div>
            <label
              htmlFor="cust-supplier"
              className="mb-1.5 block text-xs font-bold text-foreground"
            >
              {t("custReq.supplierLabel")}
            </label>
            <select
              id="cust-supplier"
              value={supplierPartyId}
              onChange={(e) => setSupplierPartyId(e.target.value)}
              disabled={loadingTargets}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              required
            >
              {(targets?.suppliers ?? []).length === 0 ? (
                <option value="">{t("custReq.noSuppliers")}</option>
              ) : (
                (targets?.suppliers ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="cust-amount"
            className="mb-1.5 block text-xs font-bold text-foreground"
          >
            {t("common.amountPkr")}
          </label>
          <input
            id="cust-amount"
            type="number"
            inputMode="decimal"
            step="any"
            min="1"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 font-display text-lg font-extrabold text-foreground"
            required
          />
        </div>

        <div>
          <label
            htmlFor="cust-title"
            className="mb-1.5 block text-xs font-bold text-foreground"
          >
            {t("qa.titleLabel")} ({t("common.optional")})
          </label>
          <input
            id="cust-title"
            type="text"
            placeholder={
              mode === "CASH_HANDOFF"
                ? t("custReq.handoffPlaceholder")
                : t("custReq.supplierPlaceholder")
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
          />
        </div>

        <div>
          <label
            htmlFor="cust-notes"
            className="mb-1.5 block text-xs font-bold text-foreground"
          >
            {t("common.notesOptional")}
          </label>
          <input
            id="cust-notes"
            type="text"
            placeholder={t("custReq.notesPlaceholder")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={submitting || loadingTargets}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
          >
            <Send className="size-4" />
            <span>
              {submitting ? t("common.saving") : t("custReq.submitBtn")}
            </span>
          </button>
        </div>
      </form>
    </>
  );
}

export function CustodianRequestDialog({
  open,
  initialMode,
  workspaceId,
  workspaceName,
  onOpenChange,
  onSubmitted,
}: {
  open: boolean;
  initialMode: CustodianRequestMode;
  workspaceId: string;
  workspaceName: string;
  onOpenChange: (open: boolean) => void;
  onSubmitted: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-h-[90vh] max-w-md overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        {open ? (
          <CustodianRequestBody
            key={`${workspaceId}-${initialMode}`}
            initialMode={initialMode}
            workspaceId={workspaceId}
            workspaceName={workspaceName}
            onClose={() => onOpenChange(false)}
            onSubmitted={onSubmitted}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
