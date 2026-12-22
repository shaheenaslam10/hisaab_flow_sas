"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, UserPlus } from "lucide-react";
import type { WorkspaceTemplate } from "@/generated/prisma/client";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getTemplateLabel, type I18nKey } from "@/lib/i18n";

const TEMPLATES: Array<{
  id: WorkspaceTemplate;
  descKey: I18nKey;
}> = [
  { id: "FURNITURE_SHOP", descKey: "auth.tplFurnitureDesc" },
  { id: "HOME_HOUSEHOLD", descKey: "auth.tplHomeDesc" },
  { id: "WORKSHOP_FLEET", descKey: "auth.tplWorkshopDesc" },
  { id: "RETAIL_GENERAL", descKey: "auth.tplRetailDesc" },
  { id: "CUSTOM", descKey: "auth.tplCustomDesc" },
];

const BUILTIN_TEMPLATE_MAP = new Map<string, I18nKey>(
  TEMPLATES.map((item) => [item.id, item.descKey])
);

interface DynamicTemplateItem {
  code: string;
  name: string;
  description: string;
  defaultWorkspaceType: string;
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
  const [workspaceName, setWorkspaceName] = React.useState("");
  const [templateCode, setTemplateCode] = React.useState<string>("FURNITURE_SHOP");
  const [dynamicTemplates, setDynamicTemplates] = React.useState<
    DynamicTemplateItem[]
  >([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/templates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((payload: { data?: DynamicTemplateItem[] }) => {
        if (!cancelled && Array.isArray(payload.data)) {
          setDynamicTemplates(payload.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() && !phone.trim()) {
      setErrorMsg("Enter either an email address or a phone number");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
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
          workspaceName: workspaceName.trim() || undefined,
          template: BUILTIN_TEMPLATE_MAP.has(templateCode)
            ? (templateCode as WorkspaceTemplate)
            : "CUSTOM",
          templateCode,
        }),
      });

      const payload = (await res.json()) as {
        data: unknown;
        error: { message: string } | null;
      };

      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not create account");
        return;
      }

      await refreshAuth();
      router.replace("/");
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
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("auth.registerTitle")}
          </h1>
          <p className="mt-1 text-sm font-medium text-[#141413]/80">
            {t("auth.registerSub")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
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
                minLength={6}
                placeholder={t("auth.minPasswordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
                required
              />
            </div>
          </div>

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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-tenant"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("auth.businessFamilyName")}
              </label>
              <input
                id="reg-tenant"
                type="text"
                placeholder={t("auth.businessFamilyPlaceholder")}
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
              />
            </div>

            <div>
              <label
                htmlFor="reg-workspace"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("auth.firstWorkspaceName")}
              </label>
              <input
                id="reg-workspace"
                type="text"
                placeholder={t("auth.firstWorkspacePlaceholder")}
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-foreground">
              {t("auth.chooseTemplate")}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(dynamicTemplates.length > 0
                ? dynamicTemplates.map((item) => {
                    const descKey = BUILTIN_TEMPLATE_MAP.get(item.code);
                    return {
                      code: item.code,
                      title: descKey
                        ? getTemplateLabel(locale, item.code as WorkspaceTemplate)
                        : item.name,
                      desc: descKey ? t(descKey) : item.description,
                    };
                  })
                : TEMPLATES.map((item) => ({
                    code: item.id,
                    title: getTemplateLabel(locale, item.id),
                    desc: t(item.descKey),
                  }))
              ).map((item) => {
                const selected = templateCode === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setTemplateCode(item.code)}
                    className={`bento-press flex min-h-14 cursor-pointer items-start justify-between gap-2 rounded-2xl border-[1.5px] p-3 text-start ${
                      selected
                        ? "bento-pill border-border bg-mint text-[#141413]"
                        : "border-border/30 bg-background text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold">
                        {item.title}
                      </p>
                      <p
                        className={`mt-0.5 text-xs ${
                          selected
                            ? "text-[#141413]/80"
                            : "text-muted-foreground"
                        }`}
                      >
                        {item.desc}
                      </p>
                    </div>
                    {selected ? (
                      <Check className="mt-0.5 size-4 shrink-0" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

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
