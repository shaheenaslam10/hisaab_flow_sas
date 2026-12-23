"use client";

import * as React from "react";
import {
  Box,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Crown,
  DatabaseBackup,
  Download,
  Gauge,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  User,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { BillingTab } from "@/components/settings/billing-tab";
import type { AuditLogItemDTO } from "@/lib/khatta-types";
import { formatShortDate } from "@/lib/ledger-types";
import type { I18nKey } from "@/lib/i18n";
import type { TenantPlanUsageDTO } from "@/lib/plan-limits";
import { isAiEnabled } from "@/lib/features";
import {
  resolveWorkspaceModules,
  type WorkspaceModules,
} from "@/lib/workspace-modules";

type SettingsTab = "profile" | "billing" | "audit";

const ACTION_FILTERS = [
  { id: "", label: "All Actions" },
  { id: "TRANSACTION", label: "Ledger" },
  { id: "WORK_LOG", label: "Work Logs" },
  { id: "SETTLED", label: "Settlements" },
  { id: "PASSWORD", label: "Passwords" },
  { id: "MEMBER", label: "Roles" },
];

const updates = registerPlugin<{
  installed(): Promise<{ version: string }>;
  check(): Promise<void>;
}>("AppUpdates");

function AndroidUpdates() {
  const [version, setVersion] = React.useState("");
  const [failed, setFailed] = React.useState(false);
  const { locale } = useLanguage();
  const urdu = locale === "ur";
  React.useEffect(() => {
    if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("AppUpdates")) return;
    updates.installed().then(result => setVersion(result.version)).catch(() => setFailed(true));
  }, []);

  const style = "bento-pill bento-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-4 text-sm font-bold text-foreground hover:bg-secondary";
  return (
    <section aria-label="Android updates" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-border/30 bg-mint/20 p-4">
      <div className="flex items-center gap-3">
        <Smartphone className="size-5 shrink-0 text-cobalt" />
        <div>
          <h3 className="font-display text-sm font-extrabold">HisaabFlow Android</h3>
          <p className="text-xs text-muted-foreground">
            {version ? <>{urdu ? "موجودہ ورژن" : "Installed version"} <bdi>{version}</bdi></> :
              (urdu ? "تازہ ترین ورژن انسٹال کریں" : "Install the latest version over your existing app.")}
          </p>
        </div>
      </div>
      {version && !failed ? (
        <button type="button" className={style} onClick={() => updates.check().catch(() => setFailed(true))}>
          <RefreshCw className="size-4 text-cobalt" />
          {urdu ? "اپ ڈیٹ چیک کریں" : "Check for updates"}
        </button>
      ) : (
        <Link href="/download" className={style}>
          <Download className="size-4 text-cobalt" />
          {urdu ? "اینڈرائیڈ ایپ ڈاؤن لوڈ کریں" : "Download Android app"}
        </Link>
      )}
    </section>
  );
}

const MODULE_ROWS: Array<{
  key: keyof WorkspaceModules;
  titleKey: I18nKey;
  descKey: I18nKey;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "units",
    titleKey: "modules.unitsTitle",
    descKey: "modules.unitsDesc",
    icon: Box,
  },
  {
    key: "agreements",
    titleKey: "modules.agreementsTitle",
    descKey: "modules.agreementsDesc",
    icon: Briefcase,
  },
  {
    key: "schedules",
    titleKey: "modules.schedulesTitle",
    descKey: "modules.schedulesDesc",
    icon: CalendarClock,
  },
  {
    key: "assets",
    titleKey: "modules.assetsTitle",
    descKey: "modules.assetsDesc",
    icon: Building2,
  },
];

function WorkspaceModulesCard() {
  const { activeWorkspace, refreshAuth, bumpDataRevision } = useWorkspace();
  const { t } = useLanguage();
  const [savingKey, setSavingKey] = React.useState<keyof WorkspaceModules | null>(
    null
  );
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState<string | null>(null);

  if (!activeWorkspace) return null;

  const resolved = resolveWorkspaceModules(activeWorkspace);

  const handleToggle = async (moduleKey: keyof WorkspaceModules) => {
    const nextModules: WorkspaceModules = {
      ...resolved,
      [moduleKey]: !resolved[moduleKey],
    };

    setSavingKey(moduleKey);
    setSavedNotice(false);
    setErrMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/modules`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nextModules),
        }
      );
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrMsg(payload.error?.message ?? "Could not update modules");
        return;
      }
      await refreshAuth();
      bumpDataRevision();
      setSavedNotice(true);
    } catch {
      setErrMsg("Network error updating modules");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <section
      aria-label={t("modules.sectionTitle")}
      className="bento-card max-w-2xl space-y-4 p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/15 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-cobalt" />
            <h2 className="font-display text-lg font-extrabold text-foreground">
              {t("modules.sectionTitle")}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {activeWorkspace.name} — {t("modules.sectionHelper")}
          </p>
        </div>

        {savedNotice ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-mint px-3 py-1 text-xs font-extrabold text-[#141413]">
            <CheckCircle2 className="size-3.5" />
            <span>{t("modules.savedMsg")}</span>
          </span>
        ) : null}
      </div>

      {errMsg ? (
        <div
          role="alert"
          className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
        >
          {errMsg}
        </div>
      ) : null}

      <div className="space-y-2.5">
        {MODULE_ROWS.map((row) => {
          const Icon = row.icon;
          const checked = resolved[row.key];
          const busy = savingKey === row.key;

          return (
            <div
              key={row.key}
              className={`flex items-center justify-between gap-3 rounded-2xl border-[1.5px] px-3.5 py-3 transition-colors ${
                checked
                  ? "border-border bg-card shadow-[2px_2px_0px_var(--hf-shadow)]"
                  : "border-border/30 bg-secondary/45"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] ${
                    checked
                      ? "border-border bg-mint text-[#141413]"
                      : "border-border/35 bg-card text-muted-foreground"
                  }`}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-extrabold text-foreground">
                    {t(row.titleKey)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(row.descKey)}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`inline-flex min-w-10 items-center justify-center rounded-full border-[1.5px] px-2 py-0.5 font-display text-[11px] font-extrabold tracking-wide ${
                    checked
                      ? "border-border bg-mint text-[#141413]"
                      : "border-border/40 bg-secondary text-muted-foreground"
                  }`}
                >
                  {checked ? t("modules.stateOn") : t("modules.stateOff")}
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={`${t(row.titleKey)} (${checked ? t("modules.stateOn") : t("modules.stateOff")})`}
                  disabled={savingKey !== null}
                  onClick={() => void handleToggle(row.key)}
                  className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-[1.5px] p-1 transition-colors disabled:opacity-60 ${
                    checked
                      ? "border-border bg-[#141413] shadow-[2px_2px_0px_var(--hf-mint)] dark:bg-cobalt dark:shadow-[2px_2px_0px_var(--hf-shadow)]"
                      : "border-border/50 bg-muted-foreground/25"
                  }`}
                >
                  <span
                    className={`block size-5 rounded-full border-[1.5px] transition-transform ${
                      checked
                        ? "translate-x-6 border-[#141413] bg-white rtl:-translate-x-6"
                        : "translate-x-0 border-border/60 bg-card"
                    }`}
                  />
                  {busy ? (
                    <span className="sr-only">{t("modules.saving")}</span>
                  ) : null}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="rounded-xl border border-dashed border-border/40 bg-secondary/30 px-3.5 py-2.5 text-xs font-medium text-muted-foreground">
        {t("modules.coreNotice")}
      </p>
    </section>
  );
}

function PlanAndBackupSection({
  onOpenBillingTab,
}: {
  onOpenBillingTab: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const { t } = useLanguage();
  const [usage, setUsage] = React.useState<TenantPlanUsageDTO | null>(null);

  const workspaceId = activeWorkspace?.id ?? null;

  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    fetch(`/api/v1/workspaces/${workspaceId}/plan-usage`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((payload: { data?: TenantPlanUsageDTO | null }) => {
        if (!cancelled) setUsage(payload.data ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  if (!activeWorkspace) return null;

  const isPrimaryOwner = activeWorkspace.role === "PRIMARY_OWNER";
  const backupLocked =
    usage?.monetizationMode === "FREEMIUM" && !usage.featureFlags.fullBackups;

  const renderBar = (label: string, used: number, max: number) => {
    const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
    const fill =
      pct >= 100 ? "bg-coral" : pct >= 80 ? "bg-amber-pop" : "bg-mint";
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-foreground">{label}</span>
          <span dir="ltr" className="tabular-nums text-muted-foreground">
            {used} / {max}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full border border-border bg-secondary">
          <div className={`h-full ${fill}`} style={{ width: `${Math.max(4, pct)}%` }} />
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-2xl space-y-6">
      {usage ? (
        <section className="bento-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/15 pb-3">
            <div className="flex items-center gap-2">
              <Gauge className="size-4 text-cobalt" />
              <h2 className="font-display text-lg font-extrabold text-foreground">
                {t("planUsage.title")}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {usage.monetizationMode === "FREE_LAUNCH" ? (
                <span className="rounded-full border border-border bg-mint px-3 py-0.5 font-display text-xs font-extrabold text-[#141413]">
                  {t("billing.earlyAccessTitle")}
                </span>
              ) : usage.isCompFree ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-amber-pop px-3 py-0.5 font-display text-xs font-extrabold text-[#141413]">
                  <Crown className="size-3.5" />
                  <span>{t("billing.vipBadge")}</span>
                </span>
              ) : (
                <span className="rounded-full border border-border bg-mint px-3 py-0.5 font-display text-xs font-extrabold text-[#141413]">
                  {usage.effectivePlan}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {renderBar(
              t("planUsage.workspaces"),
              usage.workspacesUsed,
              usage.maxWorkspaces
            )}
            {renderBar(
              t("planUsage.members"),
              usage.membersUsed,
              usage.maxMembers
            )}
            {isAiEnabled()
              ? renderBar(
                  t("planUsage.aiQuota"),
                  usage.aiCallsUsed,
                  usage.aiMonthlyQuota
                )
              : null}
          </div>
        </section>
      ) : null}

      {isPrimaryOwner ? (
        <section className="bento-card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <DatabaseBackup className="size-4 text-cobalt" />
              <h2 className="font-display text-lg font-extrabold text-foreground">
                {t("backup.title")}
              </h2>
              {backupLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-amber-pop px-2 py-0.5 text-[10px] font-extrabold text-[#141413]">
                  <Lock className="size-3" />
                  <span>{t("billing.proBadge")}</span>
                </span>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{t("backup.desc")}</p>
          </div>
          {backupLocked ? (
            <button
              type="button"
              onClick={onOpenBillingTab}
              className="bento-pill bento-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-pop px-4 font-display text-xs font-extrabold text-[#141413]"
            >
              <Lock className="size-4" />
              <span>{t("billing.upgradeRenewBtn")}</span>
            </button>
          ) : (
            <a
              href={`/api/v1/workspaces/${activeWorkspace.id}/backup.json`}
              download
              className="bento-pill bento-press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-cobalt px-4 font-display text-xs font-extrabold text-white hover:bg-cobalt/90"
            >
              <Download className="size-4" />
              <span>{t("backup.downloadBtn")}</span>
            </a>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function SettingsHub() {
  const searchParams = useSearchParams();
  const { currentUser, activeWorkspace, refreshAuth, logout } = useWorkspace();
  const { locale, setLocale, t } = useLanguage();
  const isPrimaryOwner = activeWorkspace?.role === "PRIMARY_OWNER";
  const canViewAudit =
    activeWorkspace?.role === "PRIMARY_OWNER" ||
    activeWorkspace?.role === "CO_OWNER";

  const requestedTab = searchParams.get("tab");
  const [selectedTab, setSelectedTab] = React.useState<SettingsTab | null>(null);
  const tab: SettingsTab =
    selectedTab ??
    (requestedTab === "billing" && isPrimaryOwner
      ? "billing"
      : requestedTab === "audit" && canViewAudit
        ? "audit"
        : "profile");
  const setTab = (next: SettingsTab) => setSelectedTab(next);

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
          {canViewAudit && activeWorkspace ? (
            <>
              {t("settings.subtitleWithAuditPrefix")}{" "}
              <bdi className="font-semibold text-foreground">
                {activeWorkspace.name}
              </bdi>
              .
            </>
          ) : (
            t("settings.subtitleBase")
          )}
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
          <span>{t("settings.profileTab")}</span>
        </button>

        {isPrimaryOwner ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "billing"}
            onClick={() => setTab("billing")}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-display text-sm font-bold transition-colors ${
              tab === "billing"
                ? "border-[1.5px] border-border bg-mint text-[#141413]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <CreditCard className="size-4" />
            <span>{t("billing.tabTitle")}</span>
          </button>
        ) : null}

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
            <span>{t("settings.auditTab")}</span>
          </button>
        ) : null}
      </div>

      {tab === "profile" ? (
        <div className="space-y-6">
          {canViewAudit && activeWorkspace ? <WorkspaceModulesCard /> : null}

          <PlanAndBackupSection
            onOpenBillingTab={() => setTab("billing")}
          />

          <form
            onSubmit={handleSaveProfile}
            className="bento-card max-w-2xl space-y-5 p-6"
          >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/15 pb-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-foreground">
                Profile Details
              </h2>
              <p className="text-xs text-muted-foreground">
                Signed in as {currentUser?.email ?? currentUser?.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-coral/15 px-3.5 text-xs font-extrabold text-coral-strong hover:bg-coral/25"
            >
              <LogOut className="size-3.5" />
              <span>{t("nav.signOut")}</span>
            </button>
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

          <AndroidUpdates />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-6 font-display text-sm font-bold text-white disabled:opacity-50"
            >
              {savingProfile ? t("common.saving") : t("settings.saveChanges")}
            </button>
          </div>
          </form>
        </div>
      ) : tab === "billing" && isPrimaryOwner ? (
        <BillingTab />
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
