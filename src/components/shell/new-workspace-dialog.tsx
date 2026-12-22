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
import {
  getTemplateLabel,
  getWorkspaceTypeLabel,
  type I18nKey,
} from "@/lib/i18n";
import { normalizeWorkspaceTemplateForType } from "@/lib/workspace-modules";

const SPACE_PRESETS: Array<{
  id: string;
  type: WorkspaceType;
  template: WorkspaceTemplate;
  titleKey: I18nKey;
  descKey: I18nKey;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "furniture",
    type: "BUSINESS",
    template: "FURNITURE_SHOP",
    titleKey: "space.presetFurnitureTitle",
    descKey: "space.presetFurnitureDesc",
    badgeClass: "bg-cobalt text-white",
    icon: Store,
  },
  {
    id: "retail",
    type: "BUSINESS",
    template: "RETAIL_GENERAL",
    titleKey: "space.presetShopTitle",
    descKey: "space.presetShopDesc",
    badgeClass: "bg-amber-pop text-[#141413]",
    icon: Building2,
  },
  {
    id: "home",
    type: "HOME",
    template: "HOME_HOUSEHOLD",
    titleKey: "space.presetHomeTitle",
    descKey: "space.presetHomeDesc",
    badgeClass: "bg-mint text-[#141413]",
    icon: Home,
  },
  {
    id: "personal",
    type: "PERSONAL",
    template: "CUSTOM",
    titleKey: "space.presetPersonalTitle",
    descKey: "space.presetPersonalDesc",
    badgeClass: "bg-coral text-white",
    icon: User,
  },
];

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

interface DynamicTemplateOption {
  code: string;
  name: string;
  description: string;
  defaultWorkspaceType: WorkspaceType;
}

const BUILTIN_TEMPLATE_SET = new Set<string>(TEMPLATE_OPTIONS);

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
  const [templateCode, setTemplateCode] = React.useState<string>("FURNITURE_SHOP");
  const [dynamicTemplates, setDynamicTemplates] = React.useState<
    DynamicTemplateOption[]
  >([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/v1/templates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((payload: { data?: DynamicTemplateOption[] }) => {
        if (!cancelled && Array.isArray(payload.data)) {
          setDynamicTemplates(payload.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleTypeChange = (nextType: WorkspaceType) => {
    setType(nextType);
    if (BUILTIN_TEMPLATE_SET.has(templateCode)) {
      const normalized = normalizeWorkspaceTemplateForType(
        nextType,
        templateCode as WorkspaceTemplate
      );
      if (normalized !== templateCode) {
        setTemplateCode(normalized);
      }
    }
  };

  const handleTemplateChange = (code: string) => {
    setTemplateCode(code);
    const matched = dynamicTemplates.find((d) => d.code === code);
    if (matched) {
      setType(matched.defaultWorkspaceType);
      return;
    }
    if (code === "HOME_HOUSEHOLD") setType("HOME");
    else if (code === "WORKSHOP_FLEET") setType("GODOWN");
    else if (code === "FURNITURE_SHOP" || code === "RETAIL_GENERAL") {
      setType("BUSINESS");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg("Enter a workspace name (at least 2 characters)");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const enumTemplate: WorkspaceTemplate = BUILTIN_TEMPLATE_SET.has(
        templateCode
      )
        ? (templateCode as WorkspaceTemplate)
        : "CUSTOM";
      await createWorkspace({
        name: name.trim(),
        type,
        template: enumTemplate,
        templateCode,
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
      <DialogContent className="bento-card max-h-[90vh] max-w-lg overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold text-foreground">
            {t("ws.createTitle")}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {t("ws.createDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          {/* Quick Friendly Presets */}
          <div>
            <p className="mb-1.5 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              {t("ws.templateLabel")}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SPACE_PRESETS.map((preset) => {
                const Icon = preset.icon;
                const active =
                  type === preset.type && templateCode === preset.template;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setType(preset.type);
                      setTemplateCode(preset.template);
                    }}
                    className={`bento-press flex min-h-14 cursor-pointer items-center gap-2.5 rounded-xl border-[1.5px] p-2.5 text-start transition-colors ${
                      active
                        ? "bento-pill border-border bg-mint/35 text-foreground"
                        : "border-border/30 bg-secondary/50 text-foreground hover:bg-secondary"
                    }`}
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-border ${preset.badgeClass}`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-xs font-extrabold">
                        {t(preset.titleKey)}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {t(preset.descKey)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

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
                    onClick={() => handleTypeChange(option.value)}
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
              value={templateCode}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-medium text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
            >
              {dynamicTemplates.length > 0
                ? dynamicTemplates.map((tpl) => (
                    <option key={tpl.code} value={tpl.code}>
                      {BUILTIN_TEMPLATE_SET.has(tpl.code)
                        ? getTemplateLabel(locale, tpl.code as WorkspaceTemplate)
                        : tpl.name}
                    </option>
                  ))
                : TEMPLATE_OPTIONS.map((tpl) => (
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
