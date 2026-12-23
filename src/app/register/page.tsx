"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  Check,
  Home,
  Sparkles,
  UserPlus,
  Wallet,
  Warehouse,
} from "lucide-react";
import type {
  MonetizationMode,
  TenantPlan,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  defaultSpaceNameForTemplate,
  detectSpaceNameMismatch,
  type PlanConfigDTO,
} from "@/lib/billing-helpers";
import {
  getTemplateLabel,
  getWorkspaceTypeLabel,
  type I18nKey,
} from "@/lib/i18n";

const BUILTIN_TEMPLATES: Array<{
  code: WorkspaceTemplate;
  defaultWorkspaceType: WorkspaceType;
  descKey: I18nKey;
}> = [
  {
    code: "FURNITURE_SHOP",
    defaultWorkspaceType: "BUSINESS",
    descKey: "auth.tplFurnitureDesc",
  },
  {
    code: "WORKSHOP_FLEET",
    defaultWorkspaceType: "GODOWN",
    descKey: "auth.tplWorkshopDesc",
  },
  {
    code: "RETAIL_GENERAL",
    defaultWorkspaceType: "BUSINESS",
    descKey: "auth.tplRetailDesc",
  },
  {
    code: "HOME_HOUSEHOLD",
    defaultWorkspaceType: "HOME",
    descKey: "auth.tplHomeDesc",
  },
  {
    code: "CUSTOM",
    defaultWorkspaceType: "PERSONAL",
    descKey: "auth.tplCustomDesc",
  },
];

const BUILTIN_DESC_MAP = new Map<string, I18nKey>(
  BUILTIN_TEMPLATES.map((item) => [item.code, item.descKey])
);

interface DynamicTemplateItem {
  code: string;
  name: string;
  description: string;
  defaultWorkspaceType: WorkspaceType;
}

interface PlansPublicResponse {
  monetizationMode: MonetizationMode;
  trialDays: number;
  plans: PlanConfigDTO[];
}

function typeBadgeMeta(type: WorkspaceType): {
  bg: string;
  text: string;
  icon: typeof Building2;
} {
  if (type === "HOME") {
    return { bg: "bg-mint", text: "text-[#141413]", icon: Home };
  }
  if (type === "PERSONAL") {
    return { bg: "bg-coral", text: "text-white", icon: Wallet };
  }
  if (type === "GODOWN") {
    return { bg: "bg-amber-pop", text: "text-[#141413]", icon: Warehouse };
  }
  return { bg: "bg-cobalt", text: "text-white", icon: Building2 };
}

export default function RegisterPage() {
  const router = useRouter();
  const { authStatus, refreshAuth } = useWorkspace();
  const { locale, t } = useLanguage();

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [tenantName, setTenantName] = React.useState("");

  const [dynamicTemplates, setDynamicTemplates] = React.useState<
    DynamicTemplateItem[]
  >([]);
  const [selectedCodes, setSelectedCodes] = React.useState<string[]>([
    "FURNITURE_SHOP",
  ]);
  const [spaceNames, setSpaceNames] = React.useState<Record<string, string>>({
    FURNITURE_SHOP: defaultSpaceNameForTemplate("FURNITURE_SHOP"),
  });

  const [plansMeta, setPlansMeta] = React.useState<PlansPublicResponse | null>(
    null
  );
  const [selectedPlan, setSelectedPlan] = React.useState<TenantPlan>("FREE");
  const [startTrial, setStartTrial] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const postRegisterTargetRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/v1/templates", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/v1/plans", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { data: null }))
        .catch(() => ({ data: null })),
    ]).then(
      ([tplPayload, planPayload]: [
        { data?: DynamicTemplateItem[] },
        { data?: PlansPublicResponse | null },
      ]) => {
        if (cancelled) return;
        if (Array.isArray(tplPayload.data) && tplPayload.data.length > 0) {
          setDynamicTemplates(tplPayload.data);
        }
        if (planPayload.data) {
          setPlansMeta(planPayload.data);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace(postRegisterTargetRef.current ?? "/");
    }
  }, [authStatus, router]);

  const templateCards = React.useMemo(() => {
    if (dynamicTemplates.length > 0) {
      return dynamicTemplates.map((item) => {
        const descKey = BUILTIN_DESC_MAP.get(item.code);
        return {
          code: item.code,
          defaultWorkspaceType: item.defaultWorkspaceType,
          title: descKey
            ? getTemplateLabel(locale, item.code as WorkspaceTemplate)
            : item.name,
          desc: descKey ? t(descKey) : item.description,
          fallbackName: defaultSpaceNameForTemplate(item.code, item.name),
        };
      });
    }
    return BUILTIN_TEMPLATES.map((item) => ({
      code: item.code,
      defaultWorkspaceType: item.defaultWorkspaceType,
      title: getTemplateLabel(locale, item.code),
      desc: t(item.descKey),
      fallbackName: defaultSpaceNameForTemplate(item.code),
    }));
  }, [dynamicTemplates, locale, t]);

  const monetizationMode: MonetizationMode =
    plansMeta?.monetizationMode ?? "FREE_LAUNCH";
  const freePlanMaxSpaces =
    plansMeta?.plans.find((p) => p.plan === "FREE")?.maxWorkspaces ?? 2;
  const needsUpgradeInFreemium =
    monetizationMode === "FREEMIUM" &&
    selectedCodes.length > freePlanMaxSpaces;

  const toggleSpace = (code: string, fallbackName: string) => {
    setSelectedCodes((prev) => {
      const next = prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [...prev, code];
      if (
        monetizationMode === "FREEMIUM" &&
        next.length > freePlanMaxSpaces &&
        selectedPlan === "FREE"
      ) {
        setSelectedPlan("PRO");
        if ((plansMeta?.trialDays ?? 0) > 0) {
          setStartTrial(true);
        }
      }
      return next;
    });
    setSpaceNames((prev) =>
      prev[code] ? prev : { ...prev, [code]: fallbackName }
    );
  };

  const suggestedGroupPlaceholder = name.trim()
    ? `${name.trim()}'s Group`
    : t("reg.accountGroupPlaceholder");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (password.length < 8) {
      setErrorMsg(t("reg.passwordMin8Err"));
      return;
    }

    if (!email.trim() && !phone.trim()) {
      setErrorMsg("Enter either an email address or a phone number");
      return;
    }

    if (selectedCodes.length === 0) {
      setErrorMsg(t("reg.selectAtLeastOne"));
      return;
    }

    const spaces = selectedCodes.map((code) => {
      const card = templateCards.find((c) => c.code === code);
      return {
        templateCode: code,
        name:
          (spaceNames[code] ?? "").trim() ||
          card?.fallbackName ||
          defaultSpaceNameForTemplate(code),
      };
    });

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          password,
          tenantName: tenantName.trim() || undefined,
          spaces,
          selectedPlan:
            monetizationMode === "FREEMIUM" ? selectedPlan : undefined,
          startTrial:
            monetizationMode === "FREEMIUM" && selectedPlan !== "FREE"
              ? startTrial
              : false,
        }),
      });

      const payload = (await res.json()) as {
        data: { redirectTo?: string } | null;
        error: { message: string } | null;
      };

      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create account");
        return;
      }

      const target = payload.data?.redirectTo === "/spaces" ? "/spaces" : "/";
      postRegisterTargetRef.current = target;
      await refreshAuth();
      router.replace(target);
      router.refresh();
    } catch {
      setErrorMsg("Could not reach server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 pt-4 pb-12 sm:px-6">
      <section className="bento-card overflow-hidden">
        <div className="border-b-[1.5px] border-border bg-mint px-6 py-5 text-[#141413]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              {t("auth.registerTitle")}
            </h1>
            {monetizationMode === "FREE_LAUNCH" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#141413] bg-white px-3 py-1 font-display text-xs font-extrabold text-[#141413]">
                <Sparkles className="size-3.5 text-cobalt" />
                <span>{t("reg.earlyAccessBadge")}</span>
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm font-medium text-[#141413]/80">
            {t("auth.registerSub")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Row 1: Your Name + Password (min 8 chars) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-name"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("auth.yourName")}
              </label>
              <input
                id="reg-name"
                type="text"
                placeholder={t("auth.yourNamePlaceholder")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
                required
              />
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("auth.password")}
              </label>
              <input
                id="reg-password"
                type="password"
                minLength={8}
                placeholder={t("reg.minPassword8")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
                required
              />
            </div>
          </div>

          {/* Row 2: Email + Phone */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-email"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("auth.emailOrUsePhone")}
              </label>
              <input
                id="reg-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
              />
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("auth.phoneOptional")}
              </label>
              <input
                id="reg-phone"
                type="tel"
                placeholder="+923001234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
              />
            </div>
          </div>

          {/* Row 3: Account / Group Name ONLY (detached First Workspace Name removed!) */}
          <div>
            <label
              htmlFor="reg-tenant"
              className="mb-1 block text-sm font-semibold text-foreground"
            >
              {t("reg.accountGroupName")}
            </label>
            <p className="mb-1.5 text-xs text-muted-foreground">
              {t("reg.accountGroupHelper")}
            </p>
            <input
              id="reg-tenant"
              type="text"
              placeholder={suggestedGroupPlaceholder}
              value={tenantName}
              onChange={(e) => setTenantName(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
            />
          </div>

          {/* Multi-Select Starter Spaces */}
          <div>
            <div className="mb-2">
              <p className="font-display text-sm font-extrabold text-foreground">
                {t("reg.chooseSpacesTitle")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("reg.chooseSpacesSub")}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {templateCards.map((item) => {
                const selected = selectedCodes.includes(item.code);
                const badge = typeBadgeMeta(item.defaultWorkspaceType);
                const TypeIcon = badge.icon;
                const currentName = spaceNames[item.code] ?? item.fallbackName;
                const mismatch = selected
                  ? detectSpaceNameMismatch(
                      item.defaultWorkspaceType,
                      currentName
                    )
                  : null;

                return (
                  <div
                    key={item.code}
                    className={`rounded-2xl border-[1.5px] p-3.5 transition-colors ${
                      selected
                        ? "border-border bg-mint/25 shadow-[2px_2px_0px_var(--hf-shadow)]"
                        : "border-border/30 bg-background hover:bg-secondary/60"
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      onClick={() => toggleSpace(item.code, item.fallbackName)}
                      className="flex min-h-11 w-full cursor-pointer items-start justify-between gap-2 text-start"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-sm font-extrabold text-foreground">
                            {item.title}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-extrabold ${badge.bg} ${badge.text}`}
                          >
                            <TypeIcon className="size-2.5" />
                            <span>
                              {getWorkspaceTypeLabel(
                                locale,
                                item.defaultWorkspaceType
                              )}
                            </span>
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.desc}
                        </p>
                      </div>

                      <span
                        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] ${
                          selected
                            ? "border-border bg-[#141413] text-mint"
                            : "border-border/40 bg-card"
                        }`}
                      >
                        {selected ? <Check className="size-3.5" /> : null}
                      </span>
                    </button>

                    {selected ? (
                      <div className="mt-3 border-t border-border/15 pt-2.5">
                        <label
                          htmlFor={`space-name-${item.code}`}
                          className="mb-1 block text-[11px] font-bold text-foreground/80"
                        >
                          {t("reg.spaceNameLabel")}
                        </label>
                        <input
                          id={`space-name-${item.code}`}
                          type="text"
                          value={currentName}
                          onChange={(e) =>
                            setSpaceNames((prev) => ({
                              ...prev,
                              [item.code]: e.target.value,
                            }))
                          }
                          placeholder={item.fallbackName}
                          className="min-h-10 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm font-semibold text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
                        />

                        {mismatch ? (
                          <p
                            role="status"
                            className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-amber-pop/60 bg-amber-soft/70 px-2.5 py-1.5 text-[11px] font-semibold text-[#141413]"
                          >
                            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                            <span>
                              {mismatch === "BUSINESS_NAMED_HOME"
                                ? t("reg.mismatchBusinessHome")
                                : t("reg.mismatchHomeBusiness")}
                            </span>
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Plan Step — Shown ONLY when monetizationMode === FREEMIUM */}
          {monetizationMode === "FREEMIUM" && plansMeta ? (
            <div className="rounded-2xl border-[1.5px] border-border bg-secondary/40 p-4 space-y-3">
              <div>
                <p className="font-display text-sm font-extrabold text-foreground">
                  {t("reg.selectPlanTitle")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {needsUpgradeInFreemium
                    ? t("reg.planLimitHint")
                    : t("reg.freeIncludesTwo")}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {plansMeta.plans.map((p) => {
                  const isSelected = selectedPlan === p.plan;
                  const disabledFree =
                    p.plan === "FREE" && needsUpgradeInFreemium;
                  return (
                    <button
                      key={p.plan}
                      type="button"
                      disabled={disabledFree}
                      onClick={() => {
                        setSelectedPlan(p.plan);
                        if (p.plan !== "FREE" && plansMeta.trialDays > 0) {
                          setStartTrial(true);
                        } else {
                          setStartTrial(false);
                        }
                      }}
                      className={`bento-press rounded-xl border-[1.5px] p-3 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        isSelected
                          ? "border-border bg-mint text-[#141413] shadow-[2px_2px_0px_var(--hf-shadow)]"
                          : "border-border/30 bg-card text-foreground hover:bg-secondary"
                      }`}
                    >
                      <p className="font-display text-sm font-extrabold">
                        {locale === "ur" ? p.displayNameUr : p.displayName}
                      </p>
                      <p
                        dir="ltr"
                        className="tabular-nums mt-0.5 font-display text-base font-extrabold"
                      >
                        Rs. {Number(p.monthlyPricePkr).toLocaleString("en-PK")}
                        <span className="text-[11px] font-semibold opacity-75">
                          {" "}
                          {t("billing.perMonth")}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] opacity-80">
                        {p.maxWorkspaces} {t("billing.spacesUsed")} ·{" "}
                        {p.maxMembers} {t("billing.membersUsed")}
                      </p>
                    </button>
                  );
                })}
              </div>

              {selectedPlan !== "FREE" && plansMeta.trialDays > 0 ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/40 bg-card px-3 py-2 text-xs font-bold text-foreground">
                  <input
                    type="checkbox"
                    checked={startTrial}
                    onChange={(e) => setStartTrial(e.target.checked)}
                    className="size-4 accent-cobalt"
                  />
                  <span>
                    {t("reg.startTrialLabel")} ({plansMeta.trialDays}d)
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-sm font-semibold text-coral-strong dark:text-coral"
            >
              {errorMsg}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="bento-pill bento-press flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cobalt font-display text-base font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
          >
            <UserPlus className="size-5" />
            <span>
              {submitting ? t("auth.creatingAccount") : t("auth.createAccountBtn")}
            </span>
          </button>

          <p className="text-center text-sm text-muted-foreground">
            {t("auth.alreadyHaveAccount")}{" "}
            <Link
              href="/login"
              className="font-bold text-cobalt underline underline-offset-4 hover:opacity-80"
            >
              {t("auth.signInLink")}
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
