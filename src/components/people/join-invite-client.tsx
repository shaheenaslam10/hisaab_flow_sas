"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Shield, UserPlus, Wallet } from "lucide-react";
import { BrandMark } from "@/components/shell/app-shell";
import { useLanguage } from "@/components/shell/language-context";
import { useWorkspace } from "@/components/shell/workspace-context";
import { getRoleLabel } from "@/lib/i18n";
import type { PublicInviteInfoDTO } from "@/lib/invites";

export function JoinInviteClient({ token }: { token: string }) {
  const router = useRouter();
  const { locale, toggleLocale, t } = useLanguage();
  const { authStatus, currentUser, refreshAuth, setActiveWorkspaceId } =
    useWorkspace();

  const [invite, setInvite] = React.useState<PublicInviteInfoDTO | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [mode, setMode] = React.useState<"signup" | "login">("signup");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch(`/api/v1/invites/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: PublicInviteInfoDTO | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setLoadError(payload.error?.message ?? "Invite link not found");
          setLoading(false);
          return;
        }
        setInvite(payload.data);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Could not reach server");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAccept = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const body =
        authStatus === "authenticated"
          ? {}
          : {
              mode,
              name: mode === "signup" ? name.trim() : undefined,
              email: email.trim() || undefined,
              phone: phone.trim() || undefined,
              password,
            };

      const res = await fetch(
        `/api/v1/invites/${encodeURIComponent(token)}/accept`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      const payload = (await res.json()) as {
        data: { workspaceId: string } | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not accept invite");
        return;
      }
      await refreshAuth();
      setActiveWorkspaceId(payload.data.workspaceId);
      router.replace("/");
      router.refresh();
    } catch {
      setErrorMsg("Network error accepting invite");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-4">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-display text-lg font-extrabold text-foreground">
            HisaabFlow
          </span>
        </Link>
        <button
          type="button"
          onClick={toggleLocale}
          className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-mint px-3 text-xs font-extrabold text-[#141413]"
        >
          {locale === "en" ? "اردو" : "EN"}
        </button>
      </div>

      <main className="mx-auto max-w-lg px-4 pt-4 pb-12">
        {loading ? (
          <div className="bento-card h-64 animate-pulse p-6" />
        ) : loadError || !invite || invite.isExpired || invite.isAccepted ? (
          <section className="bento-card space-y-4 p-6 text-center">
            <h1 className="font-display text-xl font-extrabold text-foreground">
              {t("invite.invalidTitle")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {loadError ??
                (invite?.isAccepted
                  ? "This invite link has already been used."
                  : "This invite link has expired. Ask the owner for a fresh link.")}
            </p>
            <Link
              href="/login"
              className="bento-pill bento-press inline-flex min-h-11 items-center justify-center rounded-xl bg-cobalt px-5 text-sm font-bold text-white"
            >
              {t("auth.signInLink")}
            </Link>
          </section>
        ) : (
          <section className="bento-card overflow-hidden">
            <div className="border-b-[1.5px] border-border bg-mint p-6 text-[#141413]">
              <p className="text-xs font-extrabold uppercase tracking-wide opacity-80">
                {t("invite.joinTitle")}
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold">
                {invite.workspaceName}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#141413] bg-white px-3 py-0.5 text-xs font-extrabold text-[#141413]">
                  <Shield className="size-3.5" />
                  <span>
                    {t("invite.joinAsRole")}: {getRoleLabel(locale, invite.role)}
                  </span>
                </span>
                <span className="rounded-full border border-[#141413]/40 bg-[#141413]/10 px-2.5 py-0.5 text-xs font-bold">
                  {invite.spaceGroup === "LIFE"
                    ? t("space.badgeLife")
                    : t("space.badgeBusiness")}
                </span>
              </div>
            </div>

            <div className="space-y-4 p-6">
              {invite.autoCreateCustodianWallet ? (
                <div className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-border bg-amber-soft/45 p-3 text-xs font-semibold text-foreground">
                  <Wallet className="mt-0.5 size-4 shrink-0 text-amber-pop" />
                  <span>
                    {t("invite.autoWalletNote")}
                    {invite.walletName ? ` (${invite.walletName})` : ""}
                  </span>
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

              {authStatus === "authenticated" && currentUser ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Signed in as{" "}
                    <strong className="text-foreground">
                      {currentUser.name}
                    </strong>{" "}
                    ({currentUser.email ?? currentUser.phone}).
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleAccept()}
                    className="bento-pill bento-press flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cobalt font-display text-sm font-extrabold text-white disabled:opacity-60"
                  >
                    <Check className="size-4" />
                    <span>
                      {submitting
                        ? t("invite.joining")
                        : t("invite.joinSignedInBtn")}
                    </span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAccept} className="space-y-4">
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border-[1.5px] border-border bg-secondary p-1">
                    <button
                      type="button"
                      onClick={() => setMode("signup")}
                      className={`min-h-10 cursor-pointer rounded-lg text-xs font-extrabold ${
                        mode === "signup"
                          ? "bg-mint text-[#141413]"
                          : "text-muted-foreground"
                      }`}
                    >
                      {t("invite.joinNewAccount")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("login")}
                      className={`min-h-10 cursor-pointer rounded-lg text-xs font-extrabold ${
                        mode === "login"
                          ? "bg-mint text-[#141413]"
                          : "text-muted-foreground"
                      }`}
                    >
                      {t("invite.joinExistingAccount")}
                    </button>
                  </div>

                  {mode === "signup" ? (
                    <div>
                      <label
                        htmlFor="join-name"
                        className="mb-1 block text-xs font-bold text-foreground"
                      >
                        {t("auth.yourName")}
                      </label>
                      <input
                        id="join-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
                      />
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="join-email"
                        className="mb-1 block text-xs font-bold text-foreground"
                      >
                        {t("auth.emailOrUsePhone")}
                      </label>
                      <input
                        id="join-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="join-phone"
                        className="mb-1 block text-xs font-bold text-foreground"
                      >
                        {t("auth.phoneOptional")}
                      </label>
                      <input
                        id="join-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="join-password"
                      className="mb-1 block text-xs font-bold text-foreground"
                    >
                      {t("auth.password")}
                    </label>
                    <input
                      id="join-password"
                      type="password"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="bento-pill bento-press flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cobalt font-display text-sm font-extrabold text-white disabled:opacity-60"
                  >
                    <UserPlus className="size-4" />
                    <span>
                      {submitting
                        ? t("invite.joining")
                        : mode === "signup"
                          ? t("invite.joinNewAccount")
                          : t("invite.joinExistingAccount")}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
