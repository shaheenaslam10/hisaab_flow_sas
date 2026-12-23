"use client";

import * as React from "react";
import {
  Ban,
  Check,
  Copy,
  MessageCircle,
  Printer,
  ReceiptText,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";
import { useWorkspace } from "@/components/shell/workspace-context";
import type { SalesInvoiceDTO } from "@/lib/invoices";
import { formatPKR, formatShortDate } from "@/lib/ledger-types";
import {
  buildWhatsAppUrl,
  formatSalesInvoiceWhatsApp,
} from "@/lib/whatsapp-share";

export function InvoicePreviewDialog({
  invoice,
  workspaceName,
  onClose,
  onVoided,
}: {
  invoice: SalesInvoiceDTO | null;
  workspaceName: string;
  onClose: () => void;
  onVoided?: (voided: SalesInvoiceDTO) => void;
}) {
  const { locale, t } = useLanguage();
  const { activeWorkspace, bumpDataRevision } = useWorkspace();
  const [copied, setCopied] = React.useState(false);
  const [confirmVoid, setConfirmVoid] = React.useState(false);
  const [voidReason, setVoidReason] = React.useState("");
  const [voiding, setVoiding] = React.useState(false);
  const [voidError, setVoidError] = React.useState<string | null>(null);

  if (!invoice) return null;

  const canVoid =
    activeWorkspace?.role === "PRIMARY_OWNER" ||
    activeWorkspace?.role === "CO_OWNER";
  const isVoided = invoice.status === "VOIDED";

  const handleConfirmVoid = async () => {
    setVoiding(true);
    setVoidError(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${invoice.workspaceId}/invoices/${invoice.id}/void`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: voidReason.trim() || undefined }),
        }
      );
      const payload = (await res.json()) as {
        data: SalesInvoiceDTO | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setVoidError(payload.error?.message ?? "Could not void invoice");
        return;
      }
      setConfirmVoid(false);
      setVoidReason("");
      bumpDataRevision();
      onVoided?.(payload.data);
    } catch {
      setVoidError("Network error voiding invoice");
    } finally {
      setVoiding(false);
    }
  };

  const dueNum = Number(invoice.dueAmount) || 0;
  const discountNum = Number(invoice.discountAmount) || 0;

  const waText = formatSalesInvoiceWhatsApp({
    workspaceName,
    invoiceNumber: invoice.invoiceNumber,
    issuedAt: invoice.issuedAt,
    customerName: invoice.customerName,
    items: invoice.items,
    subtotal: invoice.subtotal,
    discountAmount: invoice.discountAmount,
    totalAmount: invoice.totalAmount,
    paidAmount: invoice.paidAmount,
    dueAmount: invoice.dueAmount,
    notes: invoice.notes,
  });

  const waUrl = buildWhatsAppUrl(invoice.customerPhone, waText);

  return (
    <Dialog
      open={Boolean(invoice)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="bento-card max-h-[92vh] max-w-xl overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint text-[#141413]">
              <ReceiptText className="size-4" />
            </span>
            <div>
              <DialogTitle className="font-display text-xl font-extrabold text-foreground">
                {t("inv.previewTitle")} · {invoice.invoiceNumber}
                {isVoided ? (
                  <span className="ms-2 inline-block rounded-full border border-border bg-coral px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                    {t("inv.voidedBadge")}
                  </span>
                ) : null}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {workspaceName} — {formatShortDate(invoice.issuedAt, locale)}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Printable Branded Invoice Slip */}
        <div className="mt-3 space-y-4 rounded-2xl border-[1.5px] border-border bg-background p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/20 pb-3">
            <div>
              <p className="font-display text-lg font-extrabold text-foreground">
                {workspaceName}
              </p>
              <p className="text-xs text-muted-foreground">
                {invoice.customerName
                  ? `${invoice.customerName}${invoice.customerPhone ? ` · ${invoice.customerPhone}` : ""}`
                  : t("inv.walkInCustomer")}
              </p>
            </div>
            <div className="text-end">
              <span className="inline-block rounded-full border border-border bg-mint px-2.5 py-0.5 font-display text-xs font-extrabold text-[#141413]">
                {invoice.invoiceNumber}
              </span>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {formatShortDate(invoice.issuedAt)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/20 text-muted-foreground">
                  <th className="py-1.5 text-start font-bold">
                    {t("inv.itemDesc")}
                  </th>
                  <th className="py-1.5 text-end font-bold">{t("inv.qty")}</th>
                  <th className="py-1.5 text-end font-bold">
                    {t("inv.price")}
                  </th>
                  <th className="py-1.5 text-end font-bold">
                    {t("inv.lineTotal")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/15">
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pe-2 font-semibold text-foreground">
                      {item.description}
                      {item.unitCode ? (
                        <span className="ms-1.5 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {item.unitCode}
                        </span>
                      ) : null}
                    </td>
                    <td
                      dir="ltr"
                      className="tabular-nums py-2 px-1 text-end text-foreground"
                    >
                      {item.quantity}
                    </td>
                    <td
                      dir="ltr"
                      className="tabular-nums py-2 px-1 text-end text-muted-foreground"
                    >
                      {formatPKR(item.unitPrice)}
                    </td>
                    <td
                      dir="ltr"
                      className="tabular-nums py-2 ps-1 text-end font-display font-extrabold text-foreground"
                    >
                      {formatPKR(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-1.5 border-t border-border/20 pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t("inv.subtotal")}</span>
              <span dir="ltr" className="tabular-nums font-bold text-foreground">
                {formatPKR(invoice.subtotal)}
              </span>
            </div>
            {discountNum > 0 ? (
              <div className="flex items-center justify-between text-coral-strong">
                <span>{t("inv.discount")}</span>
                <span dir="ltr" className="tabular-nums font-bold">
                  -{formatPKR(invoice.discountAmount)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-border/15 pt-1.5 font-display text-sm font-extrabold text-foreground">
              <span>{t("inv.netTotal")}</span>
              <span dir="ltr" className="tabular-nums">
                {formatPKR(invoice.totalAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t("inv.paidNow")}</span>
              <span
                dir="ltr"
                className="tabular-nums font-bold text-mint-strong"
              >
                {formatPKR(invoice.paidAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-foreground">
                {dueNum > 0 ? t("inv.balanceDue") : t("inv.paidFull")}
              </span>
              <span
                dir="ltr"
                className={`tabular-nums font-display font-extrabold ${
                  dueNum > 0 ? "text-coral-strong" : "text-mint-strong"
                }`}
              >
                {formatPKR(invoice.dueAmount)}
              </span>
            </div>
            {invoice.estimatedProfit !== null ? (
              <div className="mt-2 flex items-center justify-between rounded-xl bg-mint/25 px-3 py-1.5 text-[11px] font-bold text-foreground print-hide">
                <span>{t("inv.estProfit")}</span>
                <span dir="ltr" className="tabular-nums font-display">
                  {formatPKR(invoice.estimatedProfit)}
                </span>
              </div>
            ) : null}
          </div>

          {invoice.notes ? (
            <p className="border-t border-border/15 pt-2 text-[11px] text-muted-foreground">
              {invoice.notes}
            </p>
          ) : null}
        </div>

        {/* Share & Print Actions */}
        <div className="print-hide mt-2 flex flex-wrap items-center gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="bento-pill bento-press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-xs font-extrabold text-[#141413]"
          >
            <MessageCircle className="size-4" />
            <span>{t("inv.shareWhatsApp")}</span>
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-3.5 text-xs font-bold text-white"
          >
            <Printer className="size-4" />
            <span>{t("inv.printPdf")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(waText).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              });
            }}
            className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border bg-secondary px-3 text-xs font-bold text-foreground"
          >
            {copied ? (
              <Check className="size-4 text-mint-strong" />
            ) : (
              <Copy className="size-4" />
            )}
            <span>{copied ? t("invite.copied") : t("khatta.copy")}</span>
          </button>

          {canVoid && !isVoided && !confirmVoid ? (
            <button
              type="button"
              onClick={() => {
                setConfirmVoid(true);
                setVoidError(null);
              }}
              className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border bg-coral/15 px-3 text-xs font-extrabold text-coral-strong hover:bg-coral/25"
            >
              <Ban className="size-4" />
              <span>{t("inv.voidBtn")}</span>
            </button>
          ) : null}
        </div>

        {confirmVoid && !isVoided ? (
          <div className="print-hide mt-3 space-y-2.5 rounded-2xl border-[1.5px] border-border bg-coral/12 p-4">
            <p className="font-display text-sm font-extrabold text-coral-strong">
              {t("inv.voidConfirmTitle")}
            </p>
            <p className="text-xs text-foreground/85">
              {t("inv.voidConfirmDesc")}
            </p>
            <input
              type="text"
              placeholder={t("inv.voidReasonPlaceholder")}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
            />
            {voidError ? (
              <p role="alert" className="text-xs font-bold text-coral-strong">
                {voidError}
              </p>
            ) : null}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={voiding}
                onClick={() => setConfirmVoid(false)}
                className="bento-press min-h-10 cursor-pointer rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={voiding}
                onClick={() => void handleConfirmVoid()}
                className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-coral px-4 text-xs font-extrabold text-white disabled:opacity-60"
              >
                <Ban className="size-3.5" />
                <span>{voiding ? t("inv.voiding") : t("inv.confirmVoidBtn")}</span>
              </button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
