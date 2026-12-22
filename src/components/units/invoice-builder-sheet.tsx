"use client";

import * as React from "react";
import { Plus, ReceiptText, Split, Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import type { SalesInvoiceDTO } from "@/lib/invoices";
import {
  formatPKR,
  type PartyBalanceItem,
  type WalletBalanceItem,
} from "@/lib/ledger-types";
import type { UnitSummaryItem } from "@/lib/unit-types";

interface CartLine {
  rowId: string;
  unitId: string | null;
  unitCode: string | null;
  maxQty: number | null;
  description: string;
  quantity: string;
  unitPrice: string;
}

interface WalletSplitRow {
  rowId: string;
  walletId: string;
  amount: string;
}

export function InvoiceBuilderSheet({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (invoice: SalesInvoiceDTO) => void;
}) {
  const { activeWorkspace, bumpDataRevision } = useWorkspace();
  const { t } = useLanguage();

  const [units, setUnits] = React.useState<UnitSummaryItem[]>([]);
  const [wallets, setWallets] = React.useState<WalletBalanceItem[]>([]);
  const [parties, setParties] = React.useState<PartyBalanceItem[]>([]);

  const [lines, setLines] = React.useState<CartLine[]>([
    {
      rowId: "item-1",
      unitId: null,
      unitCode: null,
      maxQty: null,
      description: "",
      quantity: "1",
      unitPrice: "",
    },
  ]);
  const [selectedUnitToAdd, setSelectedUnitToAdd] = React.useState("");
  const [discount, setDiscount] = React.useState("0");
  const [partyId, setPartyId] = React.useState("");
  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const [splitMode, setSplitMode] = React.useState(false);
  const [singleWalletId, setSingleWalletId] = React.useState("");
  const [singlePaidAmount, setSinglePaidAmount] = React.useState("");
  const [paidManuallyEdited, setPaidManuallyEdited] = React.useState(false);
  const [splits, setSplits] = React.useState<WalletSplitRow[]>([
    { rowId: "ws-1", walletId: "", amount: "" },
    { rowId: "ws-2", walletId: "", amount: "" },
  ]);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const workspaceId = activeWorkspace?.id ?? null;

  React.useEffect(() => {
    if (!open || !workspaceId) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/v1/workspaces/${workspaceId}/units`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/wallets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/parties`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([uRes, wRes, pRes]) => {
        if (cancelled) return;
        const unitList = ((uRes.data ?? []) as UnitSummaryItem[]).filter(
          (u) =>
            u.status !== "SOLD" &&
            u.status !== "ARCHIVED" &&
            u.mode !== "RAW_MATERIAL" &&
            Number(u.quantity) > 0
        );
        const walletList = (wRes.data ?? []) as WalletBalanceItem[];
        const partyList = (pRes.data ?? []) as PartyBalanceItem[];
        setUnits(unitList);
        setWallets(walletList);
        setParties(partyList);
        const defaultW =
          walletList.find((w) => !w.isExternalCustodian)?.id ??
          walletList[0]?.id ??
          "";
        setSingleWalletId((prev) => prev || defaultW);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, workspaceId]);

  const subtotal = React.useMemo(
    () =>
      lines.reduce(
        (sum, l) =>
          sum + Math.max(0, Number(l.quantity) || 0) * Math.max(0, Number(l.unitPrice) || 0),
        0
      ),
    [lines]
  );

  const discountNum = Math.max(0, Number(discount) || 0);
  const netTotal = Math.max(0, subtotal - discountNum);

  const paidNum = splitMode
    ? splits.reduce((sum, s) => sum + Math.max(0, Number(s.amount) || 0), 0)
    : paidManuallyEdited
      ? Math.max(0, Number(singlePaidAmount) || 0)
      : netTotal;

  const dueNum = Math.max(0, Math.round((netTotal - paidNum) * 100) / 100);

  const handleAddStockUnit = (unitId: string) => {
    if (!unitId) return;
    const unit = units.find((u) => u.id === unitId);
    if (!unit) return;
    const nextRow: CartLine = {
      rowId: `unit-${unit.id}-${Date.now()}`,
      unitId: unit.id,
      unitCode: unit.code,
      maxQty: Number(unit.quantity),
      description: `${unit.code} — ${unit.title}`,
      quantity: "1",
      unitPrice: unit.expectedSalePrice ? String(Number(unit.expectedSalePrice)) : "",
    };
    setLines((prev) => {
      const onlyBlank =
        prev.length === 1 &&
        !prev[0].unitId &&
        !prev[0].description.trim() &&
        !prev[0].unitPrice.trim();
      return onlyBlank ? [nextRow] : [...prev, nextRow];
    });
    setSelectedUnitToAdd("");
  };

  const handleAddCustomLine = () => {
    setLines((prev) => [
      ...prev,
      {
        rowId: `custom-${Date.now()}`,
        unitId: null,
        unitCode: null,
        maxQty: null,
        description: "",
        quantity: "1",
        unitPrice: "",
      },
    ]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!workspaceId) return;

    const validItems = lines.filter(
      (l) => l.description.trim().length > 0 && (Number(l.quantity) || 0) > 0
    );
    if (validItems.length === 0) {
      setErrorMsg("Add at least one item with a description and quantity");
      return;
    }
    if (discountNum > subtotal) {
      setErrorMsg("Discount cannot exceed bill subtotal");
      return;
    }
    if (paidNum > netTotal + 0.01) {
      setErrorMsg("Paid amount cannot exceed net total");
      return;
    }
    if (dueNum > 0.01 && !partyId) {
      setErrorMsg("Select a Customer Party for the remaining balance due");
      return;
    }

    const defaultW =
      singleWalletId ||
      wallets.find((w) => !w.isExternalCustodian)?.id ||
      wallets[0]?.id ||
      "";

    const walletSplits: Array<{ walletId: string; amount: string }> = [];
    if (splitMode) {
      for (const s of splits) {
        const amt = Number(s.amount) || 0;
        const wId = s.walletId || defaultW;
        if (amt > 0 && wId) {
          walletSplits.push({ walletId: wId, amount: amt.toFixed(2) });
        }
      }
    } else if (paidNum > 0) {
      if (!defaultW) {
        setErrorMsg("Select a wallet to receive payment");
        return;
      }
      walletSplits.push({ walletId: defaultW, amount: paidNum.toFixed(2) });
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/invoices`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyId: partyId || null,
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          discountAmount: discountNum.toFixed(2),
          notes: notes.trim() || null,
          items: validItems.map((item) => ({
            unitId: item.unitId,
            description: item.description.trim(),
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice) || 0,
          })),
          walletSplits,
        }),
      });
      const payload = (await res.json()) as {
        data: SalesInvoiceDTO | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not issue invoice");
        return;
      }
      bumpDataRevision();
      setLines([
        {
          rowId: `item-${Date.now()}`,
          unitId: null,
          unitCode: null,
          maxQty: null,
          description: "",
          quantity: "1",
          unitPrice: "",
        },
      ]);
      setDiscount("0");
      setPartyId("");
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setPaidManuallyEdited(false);
      setSinglePaidAmount("");
      setSplitMode(false);
      onOpenChange(false);
      onCreated(payload.data);
    } catch {
      setErrorMsg("Network error creating invoice");
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeWorkspace) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full max-w-xl border-s-[1.5px] border-border bg-card p-0"
      >
        <SheetHeader className="border-b border-border/15 px-5 pt-5 pb-4 text-start">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint text-[#141413]">
              <ReceiptText className="size-4" />
            </span>
            <div>
              <SheetTitle className="font-display text-xl font-extrabold text-foreground">
                {t("inv.title")}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                {t("inv.subtitle")}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"
        >
          {/* Quick Pick Stock Item + Add Custom Line */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t("inv.addStockItem")}
              value={selectedUnitToAdd}
              onChange={(e) => handleAddStockUnit(e.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-bold text-foreground"
            >
              <option value="">+ {t("inv.addStockItem")}</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.title} ({Number(u.quantity)} {u.unitOfMeasure}
                  {u.expectedSalePrice
                    ? ` · ${formatPKR(u.expectedSalePrice)}`
                    : ""}
                  )
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleAddCustomLine}
              className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-secondary px-3 text-xs font-bold text-foreground hover:bg-secondary/80"
            >
              <Plus className="size-3.5" />
              <span>{t("inv.addCustomLine")}</span>
            </button>
          </div>

          {/* Line Items Cart */}
          <div className="space-y-2.5">
            {lines.map((line, index) => {
              const rowTotal =
                Math.max(0, Number(line.quantity) || 0) *
                Math.max(0, Number(line.unitPrice) || 0);
              return (
                <div
                  key={line.rowId}
                  className="rounded-2xl border-[1.5px] border-border/35 bg-secondary/35 p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={`${t("inv.itemDesc")} #${index + 1}`}
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r) =>
                            r.rowId === line.rowId
                              ? { ...r, description: e.target.value }
                              : r
                          )
                        )
                      }
                      required
                      className="min-h-10 min-w-0 flex-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-semibold text-foreground"
                    />
                    {lines.length > 1 ? (
                      <button
                        type="button"
                        aria-label="Remove line"
                        onClick={() =>
                          setLines((prev) =>
                            prev.filter((r) => r.rowId !== line.rowId)
                          )
                        }
                        className="flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl border border-border/40 bg-card text-coral-strong hover:bg-coral/10"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[10px] font-bold text-muted-foreground">
                        {t("inv.qty")}
                        {line.maxQty !== null ? ` (max ${line.maxQty})` : ""}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        max={line.maxQty ?? undefined}
                        value={line.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((r) =>
                              r.rowId === line.rowId
                                ? { ...r, quantity: e.target.value }
                                : r
                            )
                          )
                        }
                        required
                        className="tabular-nums min-h-10 w-full rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-bold text-foreground"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-bold text-muted-foreground">
                        {t("inv.price")}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="0"
                        value={line.unitPrice}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((r) =>
                              r.rowId === line.rowId
                                ? { ...r, unitPrice: e.target.value }
                                : r
                            )
                          )
                        }
                        required
                        className="tabular-nums min-h-10 w-full rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-bold text-foreground"
                      />
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[10px] font-bold text-muted-foreground">
                        {t("inv.lineTotal")}
                      </span>
                      <div
                        dir="ltr"
                        className="tabular-nums flex min-h-10 items-center justify-end rounded-xl border border-border/25 bg-card/70 px-2.5 font-display text-xs font-extrabold text-foreground"
                      >
                        {formatPKR(rowTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Discount + Totals Summary */}
          <div className="rounded-2xl border-[1.5px] border-border bg-mint/20 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-muted-foreground">
                {t("inv.subtotal")}
              </span>
              <span dir="ltr" className="tabular-nums font-display font-bold">
                {formatPKR(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="inv-discount"
                className="font-semibold text-foreground"
              >
                {t("inv.discount")}
              </label>
              <input
                id="inv-discount"
                type="number"
                step="any"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="tabular-nums min-h-9 w-28 rounded-lg border-[1.5px] border-border bg-card px-2.5 text-end font-display text-xs font-bold text-foreground"
              />
            </div>
            <div className="flex items-center justify-between border-t border-border/20 pt-2 font-display text-sm font-extrabold text-foreground">
              <span>{t("inv.netTotal")}</span>
              <span dir="ltr" className="tabular-nums">
                {formatPKR(netTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span className={dueNum > 0 ? "text-coral-strong" : "text-mint-strong"}>
                {dueNum > 0 ? t("inv.balanceDue") : t("inv.paidFull")}
              </span>
              <span
                dir="ltr"
                className={`tabular-nums font-display ${
                  dueNum > 0 ? "text-coral-strong" : "text-mint-strong"
                }`}
              >
                {formatPKR(dueNum)}
              </span>
            </div>
          </div>

          {/* Customer */}
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="inv-party"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                {t("inv.customerParty")}
              </label>
              <select
                id="inv-party"
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-semibold text-foreground"
              >
                <option value="">{t("inv.walkInCustomer")}</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.phone ? ` (${p.phone})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {!partyId ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder={t("inv.customerNameOpt")}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="min-h-10 rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
                />
                <input
                  type="tel"
                  placeholder={t("inv.customerPhoneOpt")}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="min-h-10 rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
            ) : null}
          </div>

          {/* Payment Wallets */}
          <div className="space-y-2.5 rounded-2xl border-[1.5px] border-border/35 bg-secondary/30 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-foreground">
                {t("inv.paymentMethod")}
              </span>
              <button
                type="button"
                onClick={() => setSplitMode((v) => !v)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-bold text-foreground"
              >
                <Split className="size-3.5 text-cobalt" />
                <span>{t("inv.splitPayment")}</span>
              </button>
            </div>

            {!splitMode ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  aria-label="Payment wallet"
                  value={singleWalletId}
                  onChange={(e) => setSingleWalletId(e.target.value)}
                  className="min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-semibold text-foreground"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatPKR(w.currentBalance)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder={t("inv.paidNow")}
                  value={paidManuallyEdited ? singlePaidAmount : String(netTotal)}
                  onChange={(e) => {
                    setPaidManuallyEdited(true);
                    setSinglePaidAmount(e.target.value);
                  }}
                  className="tabular-nums min-h-11 rounded-xl border-[1.5px] border-border bg-card px-3 font-display text-xs font-bold text-foreground"
                />
              </div>
            ) : (
              <div className="space-y-2">
                {splits.map((row) => (
                  <div key={row.rowId} className="flex items-center gap-2">
                    <select
                      value={row.walletId || singleWalletId}
                      onChange={(e) =>
                        setSplits((prev) =>
                          prev.map((r) =>
                            r.rowId === row.rowId
                              ? { ...r, walletId: e.target.value }
                              : r
                          )
                        )
                      }
                      className="min-h-10 min-w-0 flex-1 rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-semibold text-foreground"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0"
                      value={row.amount}
                      onChange={(e) =>
                        setSplits((prev) =>
                          prev.map((r) =>
                            r.rowId === row.rowId
                              ? { ...r, amount: e.target.value }
                              : r
                          )
                        )
                      }
                      className="tabular-nums min-h-10 w-28 rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-bold text-foreground"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setSplits((prev) => [
                      ...prev,
                      { rowId: `ws-${Date.now()}`, walletId: singleWalletId, amount: "" },
                    ])
                  }
                  className="text-xs font-bold text-cobalt hover:underline"
                >
                  {t("inv.addSplitWallet")}
                </button>
              </div>
            )}
          </div>

          <input
            type="text"
            placeholder={t("common.notesOptional")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
          />

          {errorMsg ? (
            <p
              role="alert"
              className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
            >
              {errorMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="bento-pill bento-press min-h-12 w-full cursor-pointer rounded-xl bg-cobalt font-display text-sm font-extrabold text-white hover:bg-cobalt/90 disabled:opacity-60"
          >
            {submitting ? t("inv.issuing") : t("inv.issueBtn")}
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
