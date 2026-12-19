"use client";

import * as React from "react";
import { Building2, Home, Plus, Store, User, Warehouse } from "lucide-react";
import type { WorkspaceTemplate, WorkspaceType } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getTemplateLabel, getWorkspaceTypeLabel } from "@/lib/i18n";

const TYPE_OPTIONS: Array<{
  value: WorkspaceType;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "BUSINESS", icon: Store },
  { value: "BRANCH", icon: Building2 },
  { value: "GODOWN", icon: Warehouse },
  { value: "HOME", icon: Home },
  { value: "PERSONAL", icon: User },
];

const TEMPLATE_OPTIONS: WorkspaceTemplate[] = [
  "FURNITURE_SHOP",
  "WORKSHOP_FLEET",
  "HOME_HOUSEHOLD",
  "RETAIL_GENERAL",
  "CUSTOM",
];

export function NewWorkspaceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { createWorkspace } = useWorkspace();
  const { locale, t } = useLanguage();
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<WorkspaceType>("BUSINESS");
  const [template, setTemplate] =
    React.useState<WorkspaceTemplate>("FURNITURE_SHOP");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg("Enter a workspace name (at least 2 characters)");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await createWorkspace({
        name: name.trim(),
        type,
        template,
      });
      setName("");
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not create workspace"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {t("ws.createTitle")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("ws.createDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div>
            <label
              htmlFor="new-ws-name"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("ws.nameLabel")}
            </label>
            <input
              id="new-ws-name"
              type="text"
              placeholder={t("ws.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
              required
            />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-semibold text-foreground">
              {t("ws.typeLabel")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {TYPE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = type === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setType(option.value)}
                    className={`bento-press flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-2 text-xs font-bold ${
                      active
                        ? "bento-pill border-border bg-mint text-[#141413]"
                        : "border-border/30 bg-secondary text-foreground hover:bg-secondary/80"
                    }`}
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span>{getWorkspaceTypeLabel(locale, option.value)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="new-ws-template"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("ws.templateLabel")}
            </label>
            <select
              id="new-ws-template"
              value={template}
              onChange={(e) => setTemplate(e.target.value as WorkspaceTemplate)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-medium text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
            >
              {TEMPLATE_OPTIONS.map((tpl) => (
                <option key={tpl} value={tpl}>
                  {getTemplateLabel(locale, tpl)}
                </option>
              ))}
            </select>
          </div>

          {errorMsg ? (
            <p className="text-sm font-medium text-coral-strong" role="alert">
              {errorMsg}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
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
              <span>
                {submitting ? t("common.creating") : t("ws.createTitle")}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
