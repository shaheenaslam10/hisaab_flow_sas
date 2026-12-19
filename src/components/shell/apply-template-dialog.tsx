"use client";

import * as React from "react";
import { Check, Layers, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import type { IndustryTemplateItem } from "@/lib/super-admin";

export function ApplyTemplateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { activeWorkspace, refreshAuth, bumpDataRevision } = useWorkspace();
  const { t } = useLanguage();
  const [templates, setTemplates] = React.useState<IndustryTemplateItem[]>([]);
  const [loadedKey, setLoadedKey] = React.useState("");
  const [applyingCode, setApplyingCode] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [resultMsg, setResultMsg] = React.useState<string | null>(null);

  const fetchKey = open && activeWorkspace ? activeWorkspace.id : "";
  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  React.useEffect(() => {
    if (!fetchKey) return;
    let cancelled = false;

    fetch("/api/v1/templates", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((payload: { data?: IndustryTemplateItem[] }) => {
        if (cancelled) return;
        setTemplates(payload.data ?? []);
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchKey]);

  const handleApply = async (templateCode: string) => {
    if (!activeWorkspace) return;
    setApplyingCode(templateCode);
    setErrorMsg(null);
    setResultMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/apply-template`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ templateCode }),
        }
      );
      const payload = (await res.json()) as {
        data: {
          templateName: string;
          addedCount: number;
          skippedCount: number;
        } | null;
        error: { message: string } | null;
      };

      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not apply template");
        return;
      }

      setResultMsg(
        `Applied "${payload.data.templateName}" — added ${payload.data.addedCount} new categories (${payload.data.skippedCount} already existed).`
      );
      await refreshAuth();
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error applying industry template");
    } finally {
      setApplyingCode(null);
    }
  };

  if (!activeWorkspace) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-h-[88vh] max-w-xl overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground">
            <Layers className="size-5 text-cobalt" />
            <span>{t("nav.applyTemplate")}</span>
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("ws.applyDescPrefix")}{" "}
            <strong className="text-foreground">{activeWorkspace.name}</strong>{" "}
            {t("ws.applyDescSuffix")}
          </DialogDescription>
        </DialogHeader>

        {errorMsg ? (
          <div className="mt-3 rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong">
            {errorMsg}
          </div>
        ) : null}

        {resultMsg ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border-[1.5px] border-border bg-mint px-3.5 py-2.5 text-xs font-bold text-[#141413]">
            <Check className="size-4 shrink-0" />
            <span>{resultMsg}</span>
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          {loading ? (
            <div className="space-y-2.5">
              <div className="h-24 animate-pulse rounded-2xl bg-secondary" />
              <div className="h-24 animate-pulse rounded-2xl bg-secondary" />
            </div>
          ) : (
            templates.map((tpl) => {
              const isCurrent = activeWorkspace.template === tpl.code;
              const isBusy = applyingCode === tpl.code;
              return (
                <div
                  key={tpl.id}
                  className={`rounded-2xl border-[1.5px] border-border p-4 ${
                    isCurrent ? "bg-mint/25" : "bg-background"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-extrabold text-foreground">
                          {tpl.name}
                        </h3>
                        <span className="rounded-full border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {tpl.code}
                        </span>
                        {isCurrent ? (
                          <span className="rounded-full border border-border bg-mint px-2 py-0.5 text-[10px] font-extrabold text-[#141413]">
                            {t("common.active")}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {tpl.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={applyingCode !== null}
                      onClick={() => void handleApply(tpl.code)}
                      className="bento-pill bento-press inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-3.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <Sparkles className="size-3.5" />
                      <span>
                        {isBusy
                          ? t("ws.applying")
                          : isCurrent
                            ? t("ws.syncMissingBtn")
                            : t("ws.applyBtn")}
                      </span>
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {tpl.defaultCategories.slice(0, 7).map((cat) => (
                      <span
                        key={`${tpl.code}-${cat.name}`}
                        className="rounded-full border border-border/30 bg-card px-2.5 py-0.5 text-[11px] font-semibold text-foreground"
                      >
                        {cat.name}
                      </span>
                    ))}
                    {tpl.defaultCategories.length > 7 ? (
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        +{tpl.defaultCategories.length - 7} {t("ws.moreCategories")}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
