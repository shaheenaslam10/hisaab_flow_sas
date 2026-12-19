"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogIn, ShieldCheck, UserCheck } from "lucide-react";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";

interface DemoAccount {
  label: string;
  identifier: string;
  roleSummary: string;
  badgeClass: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: "You (Platform Owner)",
    identifier: "owner@hisaabflow.local",
    roleSummary: "Super Admin, Custodian on Shop, Owner on Home & Personal",
    badgeClass: "bg-cobalt text-white",
  },
  {
    label: "Father",
    identifier: "father@hisaabflow.local",
    roleSummary: "Primary Owner on Main Shop & Godown",
    badgeClass: "bg-mint text-[#141413]",
  },
  {
    label: "Brother",
    identifier: "brother@hisaabflow.local",
    roleSummary: "Co-Owner on Main Shop & Godown (Profit Visible)",
    badgeClass: "bg-amber-pop text-[#141413]",
  },
  {
    label: "Ustad Rafiq (Polish Team)",
    identifier: "rafiq@hisaabflow.local",
    roleSummary: "Contributor on Main Furniture Shop",
    badgeClass: "bg-secondary text-foreground",
  },
];

const SHOW_DEMO_SWITCHER = process.env.NODE_ENV !== "production";

export default function LoginPage() {
  const router = useRouter();
  const { authStatus, refreshAuth } = useWorkspace();
  const { t } = useLanguage();

  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (authStatus === "authenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  const submitCredentials = async (idValue: string, passValue: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: idValue.trim(),
          password: passValue,
        }),
      });

      const payload = (await res.json()) as {
        data: unknown;
        error: { message: string } | null;
      };

      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Sign in failed");
        return;
      }

      await refreshAuth();
      router.replace("/");
      router.refresh();
    } catch {
      setErrorMsg("Could not reach server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitCredentials(identifier, password);
  };

  const handleDemoLogin = (account: DemoAccount) => {
    setIdentifier(account.identifier);
    setPassword("password123");
    void submitCredentials(account.identifier, "password123");
  };

  return (
    <main className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 pt-4 pb-12 sm:px-6 lg:grid-cols-12 lg:items-start">
      {/* Sign In Card */}
      <section className="bento-card overflow-hidden lg:col-span-7">
        <div className="border-b-[1.5px] border-border bg-mint px-6 py-5 text-[#141413]">
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("auth.signInTitle")}
          </h1>
          <p className="mt-1 text-sm font-medium text-[#141413]/80">
            {t("auth.signInSub")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="login-identifier"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("auth.emailOrPhone")}
            </label>
            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              placeholder={t("auth.emailOrPhonePlaceholder")}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="min-h-12 w-full rounded-xl border-[1.5px] border-border bg-background px-4 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
              required
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("auth.password")}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder={t("auth.passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-12 w-full rounded-xl border-[1.5px] border-border bg-background ps-10 pe-4 text-sm text-foreground focus:outline-2 focus:outline-offset-1 focus:outline-cobalt"
                required
              />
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
            <LogIn className="size-5" />
            <span>{submitting ? t("auth.signingIn") : t("auth.signIn")}</span>
          </button>

          <p className="pt-1 text-center text-sm text-muted-foreground">
            {t("auth.noAccountPrompt")}{" "}
            <Link
              href="/register"
              className="font-bold text-cobalt underline underline-offset-4 hover:opacity-80"
            >
              {t("auth.createAccountLink")}
            </Link>
          </p>
        </form>
      </section>

      {/* Dev-Only 1-Click Demo Role Switcher */}
      {SHOW_DEMO_SWITCHER ? (
        <aside className="bento-card p-5 lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-border bg-amber-pop text-[#141413]">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-foreground">
                {t("auth.demoSwitcherTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("auth.demoSwitcherSub")}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.identifier}
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin(account)}
                className="bento-press flex min-h-14 w-full cursor-pointer items-start justify-between gap-3 rounded-2xl border-[1.5px] border-border bg-background p-3.5 text-start hover:bg-secondary/70 disabled:opacity-60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-foreground">
                      {account.label}
                    </span>
                    <span
                      className={`rounded-full border border-border px-2 py-0.5 text-[10px] font-bold ${account.badgeClass}`}
                    >
                      {t("auth.oneTap")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {account.roleSummary}
                  </p>
                  <p
                    dir="ltr"
                    className="mt-0.5 truncate text-start text-[11px] font-medium text-foreground/75"
                  >
                    {account.identifier}
                  </p>
                </div>
                <UserCheck className="mt-1 size-4 shrink-0 text-cobalt" />
              </button>
            ))}
          </div>
        </aside>
      ) : null}
    </main>
  );
}
