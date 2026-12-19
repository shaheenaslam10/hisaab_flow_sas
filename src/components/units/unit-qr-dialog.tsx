"use client";

import * as React from "react";
import QRCode from "qrcode";
import { Download, Printer, QrCode } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";

export function UnitQrDialog({
  open,
  onOpenChange,
  workspaceName,
  unit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceName: string;
  unit: { id: string; code: string; title: string };
}) {
  const { t } = useLanguage();
  const [svgMarkup, setSvgMarkup] = React.useState<string>("");
  const [pngDataUrl, setPngDataUrl] = React.useState<string>("");

  const deepLinkUrl = React.useMemo(() => {
    if (typeof window === "undefined") return `/units?open=${unit.id}`;
    return `${window.location.origin}/units?open=${encodeURIComponent(unit.id)}`;
  }, [unit.id]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;

    Promise.all([
      QRCode.toString(deepLinkUrl, {
        type: "svg",
        margin: 1,
        width: 220,
        color: { dark: "#141413", light: "#FFFFFF" },
      }),
      QRCode.toDataURL(deepLinkUrl, {
        margin: 2,
        width: 512,
        color: { dark: "#141413", light: "#FFFFFF" },
      }),
    ])
      .then(([svg, png]) => {
        if (cancelled) return;
        setSvgMarkup(svg);
        setPngDataUrl(png);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [open, deepLinkUrl]);

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const link = document.createElement("a");
    link.href = pngDataUrl;
    link.download = `${unit.code.toLowerCase()}-qr-tag.png`;
    link.click();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-w-sm border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="print-hide text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground">
            <QrCode className="size-5 text-cobalt" />
            <span>{t("units.qrTag")}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t("units.qrDesc")}
          </DialogDescription>
        </DialogHeader>

        {/* Printable Sticker Label */}
        <div className="qr-sticker-print mt-2 flex flex-col items-center rounded-2xl border-2 border-[#141413] bg-white p-5 text-center text-[#141413]">
          <p className="text-[11px] font-bold tracking-wide uppercase text-[#52514D]">
            {workspaceName}
          </p>
          <span className="mt-1 inline-block rounded-lg border-[1.5px] border-[#141413] bg-[#B4F461] px-3 py-0.5 font-display text-sm font-extrabold">
            {unit.code}
          </span>
          <p className="mt-1.5 line-clamp-2 font-display text-sm font-extrabold">
            {unit.title}
          </p>

          <div
            className="mt-3 flex size-[200px] items-center justify-center rounded-xl border border-[#141413]/20 bg-white p-2"
            aria-label={`QR code for ${unit.code}`}
          >
            {svgMarkup ? (
              <div
                className="size-full [&>svg]:size-full"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              <div className="size-40 animate-pulse rounded-lg bg-[#F2EFE8]" />
            )}
          </div>

          <p className="mt-2 max-w-full truncate font-mono text-[10px] text-[#52514D]">
            /units?open={unit.id}
          </p>
        </div>

        <div className="print-hide mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="bento-pill bento-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-bold text-white"
          >
            <Printer className="size-4" />
            <span>{t("units.printTag")}</span>
          </button>

          <button
            type="button"
            disabled={!pngDataUrl}
            onClick={handleDownloadPng}
            className="bento-pill bento-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-xs font-extrabold text-[#141413] disabled:opacity-50"
          >
            <Download className="size-4" />
            <span>{t("units.downloadPng")}</span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
