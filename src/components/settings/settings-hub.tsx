"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardList,
  Download,
  KeyRound,
  Languages,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  User,
} from "lucide-react";
import Link from "next/link";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import type { AuditLogItemDTO } from "@/lib/khatta-types";
import { formatShortDate } from "@/lib/ledger-types";

type SettingsTab = "profile" | "audit";

const ACTION_FILTERS = [
  { id: "", label: "All Actions" },
  { id: "TRANSACTION", label: "Ledger" },
  { id: "WORK_LOG", label: "Work Logs" },
  { id: "SETTLED", label: "Settlements" },
  { id: "PASSWORD", label: "Passwords" },
  { id: "MEMBER", label: "Roles" },
];

export function SettingsHub() {
  const { currentUser, activeWorkspace, refreshAuth } = useWorkspace();
  const { locale, setLocale, t } = useLanguage();
  const canViewAudit =
    activeWorkspace?.role === "PRIMARY_OWNER" ||
    activeWorkspace?.role === "CO_OWNER";

  const [tab, setTab] = React.useState<SettingsTab>("profile");

  // Profile & password state
  const [name, setName] = React.useState(currentUser?.name ?? "");
  const [phone, setPhone] = React.useState(currentUser?.phone ?? "");
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [profileMsg, setProfileMsg] = React.useState<string | null>(null);
  const [profileErr, setProfileErr] = React.useState<string | null>(null);

  // Audit log state
  const [actionFilter, setActionFilter] = React.useState("");
  const [auditSearch, setAuditSearch] = React.useState("");
  const [auditLogs, setAuditLogs] = React.useState<AuditLogItemDTO[]>([]);
  const [auditTick, setAuditTick] = React.useState(0);
  const [loadedAuditKey, setLoadedAuditKey] = React.useState<string | null>(
    null
  );
  const [auditErr, setAuditErr] = React.useState<string | null>(null);

  const auditFetchKey =
    tab === "audit" && canViewAudit && activeWorkspace
      ? `${activeWorkspace.id}:${actionFilter}:${auditTick}`
      : null;

  React.useEffect(() => {
    if (!auditFetchKey || !activeWorkspace) return;
    let cancelled = false;
    const qs = actionFilter
      ? `?action=${encodeURIComponent(actionFilter)}&limit=60`
      : "?limit=60";

    fetch(`/api/v1/workspaces/${activeWorkspace.id}/audit-logs${qs}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          data: AuditLogItemDTO[] | null;
          error: { message: string } | null;
        };
        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setAuditErr(payload.error?.message ?? "Could not load audit log");
          setLoadedAuditKey(auditFetchKey);
          return;
        }
        setAuditErr(null);
        setAuditLogs(payload.data);
        setLoadedAuditKey(auditFetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setAuditErr("Network error loading audit log");
        setLoadedAuditKey(auditFetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [auditFetchKey, activeWorkspace, actionFilter]);

  const loadingAudit =
    Boolean(auditFetchKey) && loadedAuditKey !== auditFetchKey;

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);

    if (newPassword && newPassword !== confirmPassword) {
      setProfileErr("New password and confirmation do not match");
      return;
    }

    setSavingProfile(true);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        phone: phone.trim() || null,
      };
      if (newPassword) {
        body.currentPassword = currentPassword;
        body.newPassword = newPassword;
      }

      const res = await fetch("/api/v1/auth/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as {
        data: unknown;
        error: { message: string } | null;
        meta?: { passwordChanged?: boolean; revokedOtherSessions?: number };
      };

      if (!res.ok) {
        setProfileErr(payload.error?.message ?? "Could not update profile");
        return;
      }

      await refreshAuth();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setProfileMsg(
        payload.meta?.passwordChanged
          ? `Profile & password updated (${payload.meta.revokedOtherSessions ?? 0} other session(s) signed out).`
          : "Profile details saved."
      );
    } catch {
      setProfileErr("Network error updating profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const filteredLogs = auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.entityType.toLowerCase().includes(q) ||
      JSON.stringify(log.metadata).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <section>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("settings.title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile, password security
          {canViewAudit && activeWorkspace
            ? `, and immutable audit logs for ${activeWorkspace.name}`
            : ""}
          .
        </p>
      </section>

      <div
        role="tablist"
        aria-label="Settings sections"
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border-[1.5px] border-border bg-card p-1.5 shadow-[2px_2px_0px_var(--hf-shadow)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "profile"}
          onClick={() => setTab("profile")}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-display text-sm font-bold transition-colors ${
            tab === "profile"
              ? "border-[1.5px] border-border bg-mint text-[#141413]"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <User className="size-4" />
          <span>My Profile & Password</span>
        </button>

        {canViewAudit ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "audit"}
            onClick={() => setTab("audit")}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-display text-sm font-bold transition-colors ${
              tab === "audit"
                ? "border-[1.5px] border-border bg-mint text-[#141413]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ClipboardList className="size-4" />
            <span>Workspace Audit Log</span>
          </button>
        ) : null}
      </div>

      {tab === "profile" ? (
        <form
          onSubmit={handleSaveProfile}
          className="bento-card max-w-2xl space-y-5 p-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border/15 pb-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-foreground">
                Profile Details
              </h2>
              <p className="text-xs text-muted-foreground">
                Signed in as {currentUser?.email ?? currentUser?.phone}
              </p>
            </div>
            {currentUser?.isSuperAdmin ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-cobalt px-2.5 py-1 text-xs font-extrabold text-white">
                <ShieldCheck className="size-3.5" />
                <span>Super Admin</span>
              </span>
            ) : null}
          </div>

          {profileErr ? (
            <div
              role="alert"
              className="rounded-xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-xs font-bold text-coral-strong"
            >
              {profileErr}
            </div>
          ) : null}

          {profileMsg ? (
            <div className="flex items-center gap-2 rounded-xl border-[1.5px] border-border bg-mint px-4 py-3 text-xs font-bold text-[#141413]">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{profileMsg}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-name"
                className="mb-1.5 block text-xs font-bold text-foreground"
              >
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-semibold text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>

            <div>
              <label
                htmlFor="settings-phone"
                className="mb-1.5 block text-xs font-bold text-foreground"
              >
                Phone Number (WhatsApp / Login)
              </label>
              <input
                id="settings-phone"
                type="tel"
                placeholder="+923001234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-semibold text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border-[1.5px] border-border/30 bg-secondary/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="size-4 text-cobalt" />
                <span className="font-display text-sm font-extrabold text-foreground">
                  {t("settings.languageLabel")}
                </span>
              </div>
              <div className="inline-flex rounded-xl border-[1.5px] border-border bg-card p-1">
                <button
                  type="button"
                  onClick={() => setLocale("en")}
                  className={`min-h-9 cursor-pointer rounded-lg px-3.5 text-xs font-extrabold ${
                    locale === "en"
                      ? "bg-mint text-[#141413]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  English (LTR)
                </button>
                <button
                  type="button"
                  onClick={() => setLocale("ur")}
                  className={`min-h-9 cursor-pointer rounded-lg px-3.5 text-xs font-extrabold ${
                    locale === "ur"
                      ? "bg-mint text-[#141413]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  اردو (RTL)
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border-[1.5px] border-border/30 bg-secondary/40 p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-cobalt" />
              <h3 className="font-display text-sm font-extrabold text-foreground">
                Change Password (optional)
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Leave blank to keep your current password. Changing your password
              signs out all other devices.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="settings-current-pw"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  Current Password
                </label>
                <input
                  id="settings-current-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-new-pw"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  New Password
                </label>
                <input
                  id="settings-new-pw"
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-confirm-pw"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  Confirm New Password
                </label>
                <input
                  id="settings-confirm-pw"
                  type="password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-border/30 bg-mint/20 p-4">
            <div className="flex items-center gap-2.5">
              <Smartphone className="size-5 shrink-0 text-cobalt" />
              <div>
                <p className="font-display text-sm font-extrabold text-foreground">
                  HisaabFlow Android App
                </p>
                <p className="text-xs text-muted-foreground">
                  Install the latest signed APK or PWA on your phone
                </p>
              </div>
            </div>
            <Link
              href="/download"
              className="bento-pill bento-press inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
            >
              <Download className="size-3.5 text-cobalt" />
              <span>Download Android App</span>
            </Link>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-6 font-display text-sm font-bold text-white disabled:opacity-50"
            >
              {savingProfile ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {ACTION_FILTERS.map((f) => (
                <button
                  key={f.id || "all"}
                  type="button"
                  onClick={() => setActionFilter(f.id)}
                  className={`min-h-10 cursor-pointer rounded-xl border-[1.5px] px-3 text-xs font-bold ${
                    actionFilter === f.id
                      ? "border-border bg-mint text-[#141413]"
                      : "border-border/30 bg-card text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="audit-search"
                  type="search"
                  placeholder="Search audit events..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="min-h-10 rounded-xl border-[1.5px] border-border bg-card ps-9 pe-3 text-xs text-foreground"
                />
              </div>
              <button
                type="button"
                onClick={() => setAuditTick((t) => t + 1)}
                aria-label="Refresh audit log"
                className="bento-pill bento-press flex size-10 cursor-pointer items-center justify-center rounded-xl bg-card text-foreground"
              >
                <RefreshCw
                  className={`size-4 ${loadingAudit ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          {auditErr ? (
            <div className="rounded-xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-xs font-bold text-coral-strong">
              {auditErr}
            </div>
          ) : null}

          <div className="bento-card overflow-hidden">
            {loadingAudit ? (
              <div className="space-y-2 p-5">
                <div className="h-14 animate-pulse rounded-xl bg-secondary" />
                <div className="h-14 animate-pulse rounded-xl bg-secondary" />
              </div>
            ) : filteredLogs.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                No audit events match this filter.
              </p>
            ) : (
              <div className="divide-y divide-border/15">
                {filteredLogs.map((log) => {
                  const metaPairs = Object.entries(log.metadata)
                    .filter(([, v]) => v !== null && v !== undefined && v !== "")
                    .slice(0, 5);

                  return (
                    <div
                      key={log.id}
                      className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 font-mono text-[11px] font-bold text-foreground">
                            {log.action}
                          </span>
                          <span className="text-xs font-bold text-foreground">
                            {log.actorName}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            on {log.entityType}
                          </span>
                        </div>
                        {metaPairs.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {metaPairs.map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded-md bg-secondary/70 px-2 py-0.5 text-[11px] text-muted-foreground"
                              >
                                <strong className="text-foreground">{k}:</strong>{" "}
                                {typeof v === "object"
                                  ? JSON.stringify(v)
                                  : String(v)}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <span className="tabular-nums shrink-0 text-[11px] font-semibold text-muted-foreground">
                        {formatShortDate(log.createdAt)}{" "}
                        {new Date(log.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
