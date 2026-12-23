"use client";

import * as React from "react";
import {
  Ban,
  Building2,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  CreditCard,
  Crown,
  Download,
  Edit3,
  HardDrive,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  CategoryKind,
  TenantPlan,
  WorkspaceType,
} from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  AdminOverviewData,
  AdminTenantSummary,
  IndustryTemplateItem,
} from "@/lib/super-admin";
import type { AndroidReleaseMetadata } from "@/lib/releases";
import type { TemplateCategorySeed } from "@/lib/template-seeds";
import type { WorkspaceModules } from "@/lib/workspace-modules";
import { isAiEnabled } from "@/lib/features";
import { formatPKR, formatShortDate } from "@/lib/ledger-types";
import { CreateTenantDialog } from "@/components/admin/create-tenant-dialog";
import { AdminBillingTab } from "@/components/admin/admin-billing-tab";

type AdminTab = "tenants" | "billing" | "templates";

const PLAN_BADGE_STYLES: Record<TenantPlan, string> = {
  FREE: "bg-secondary text-foreground",
  PRO: "bg-mint text-[#141413]",
  ENTERPRISE: "bg-cobalt text-white",
};

const WORKSPACE_TYPE_OPTIONS: WorkspaceType[] = [
  "BUSINESS",
  "BRANCH",
  "GODOWN",
  "HOME",
  "PERSONAL",
];

const CATEGORY_KIND_OPTIONS: CategoryKind[] = [
  "INCOME",
  "EXPENSE",
  "KHARCHA",
  "CAPITAL",
];

interface TemplateEditorState {
  id: string | null;
  code: string;
  name: string;
  description: string;
  icon: string;
  defaultWorkspaceType: WorkspaceType;
  defaultModules: WorkspaceModules;
  isActive: boolean;
  categories: TemplateCategorySeed[];
}

function createEmptyEditor(): TemplateEditorState {
  return {
    id: null,
    code: "",
    name: "",
    description: "",
    icon: "layers",
    defaultWorkspaceType: "BUSINESS",
    defaultModules: {
      units: true,
      agreements: false,
      schedules: true,
      assets: false,
    },
    isActive: true,
    categories: [
      { name: "Sales Income", kind: "INCOME", icon: "trending-up", color: "#B4F461" },
      { name: "Operating Expense", kind: "EXPENSE", icon: "receipt", color: "#FF5C35" },
    ],
  };
}

export function AdminConsole() {

  const [tab, setTab] = React.useState<AdminTab>("tenants");
  const [search, setSearch] = React.useState("");
  const [refreshTick, setRefreshTick] = React.useState(0);

  const [overview, setOverview] = React.useState<AdminOverviewData | null>(null);
  const [templates, setTemplates] = React.useState<IndustryTemplateItem[]>([]);
  const [apkMeta, setApkMeta] = React.useState<AndroidReleaseMetadata | null>(
    null
  );
  const [apkVersion, setApkVersion] = React.useState("");
  const [apkNotes, setApkNotes] = React.useState("");
  const [apkFile, setApkFile] = React.useState<File | null>(null);
  const apkFileInputRef = React.useRef<HTMLInputElement>(null);
  const [uploadingApk, setUploadingApk] = React.useState(false);
  const [copiedApkUrl, setCopiedApkUrl] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = React.useState<string | null>(null);

  // Tenant edit dialog state
  const [editingTenant, setEditingTenant] =
    React.useState<AdminTenantSummary | null>(null);
  const [tenantPlan, setTenantPlan] = React.useState<TenantPlan>("FREE");
  const [tenantQuota, setTenantQuota] = React.useState("100");
  const [tenantCompFree, setTenantCompFree] = React.useState(false);
  const [tenantCompPlan, setTenantCompPlan] = React.useState<
    "PRO" | "ENTERPRISE"
  >("PRO");
  const [tenantCompNote, setTenantCompNote] = React.useState("");
  const [tenantCompExpires, setTenantCompExpires] = React.useState("");
  const [savingTenant, setSavingTenant] = React.useState(false);
  const [createTenantOpen, setCreateTenantOpen] = React.useState(false);

  // Template create/edit dialog state
  const [templateDialogOpen, setTemplateDialogOpen] = React.useState(false);
  const [tplEditor, setTplEditor] = React.useState<TemplateEditorState>(
    createEmptyEditor
  );
  const [savingTemplate, setSavingTemplate] = React.useState(false);

  const fetchKey = "admin-" + refreshTick;
  const loading = Boolean(fetchKey) && loadedKey !== fetchKey;

  React.useEffect(() => {
    if (!fetchKey) return;
    let cancelled = false;

    Promise.all([
      fetch("/api/v1/admin/overview", {
        credentials: "include",
        cache: "no-store",
      }).then((r) => r.json()),
      fetch("/api/v1/admin/templates", {
        credentials: "include",
        cache: "no-store",
      }).then((r) => r.json()),
      fetch("/api/v1/downloads/android-apk/meta", {
        credentials: "include",
        cache: "no-store",
      }).then((r) => r.json()),
    ])
      .then(
        ([ovPayload, tplPayload, apkPayload]: [
          { data: AdminOverviewData | null; error: { message: string } | null },
          { data: IndustryTemplateItem[] | null; error: { message: string } | null },
          { data: AndroidReleaseMetadata | null },
        ]) => {
          if (cancelled) return;
          if (ovPayload.error) {
            setErrorMsg(ovPayload.error.message);
          } else {
            setOverview(ovPayload.data);
          }
          if (tplPayload.data) {
            setTemplates(tplPayload.data);
          }
          if (apkPayload.data) {
            setApkMeta(apkPayload.data);
          }
          setLoadedKey(fetchKey);
        }
      )
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Could not load Super Admin metrics");
        setLoadedKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchKey]);

  const filteredTenants = (overview?.tenants ?? []).filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.ownerName.toLowerCase().includes(q) ||
      t.ownerContact.toLowerCase().includes(q) ||
      t.plan.toLowerCase().includes(q)
    );
  });

  const openTenantEditor = (tenant: AdminTenantSummary) => {
    setEditingTenant(tenant);
    setTenantPlan(tenant.plan);
    setTenantQuota(String(tenant.aiMonthlyQuota));
    setTenantCompFree(tenant.isCompFree);
    setTenantCompPlan(
      tenant.compPlan === "ENTERPRISE" ? "ENTERPRISE" : "PRO"
    );
    setTenantCompNote(tenant.compNote ?? "");
    setTenantCompExpires(
      tenant.compExpiresAt ? tenant.compExpiresAt.slice(0, 10) : ""
    );
    setErrorMsg(null);
  };

  const patchTenant = async (
    tenantId: string,
    body: Record<string, unknown>,
    successLabel: string
  ) => {
    setSavingTenant(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/tenants/${tenantId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not update tenant");
        return;
      }
      setBannerMsg(successLabel);
      setEditingTenant(null);
      setRefreshTick((n) => n + 1);
    } catch {
      setErrorMsg("Network error updating tenant");
    } finally {
      setSavingTenant(false);
    }
  };

  const openNewTemplateDialog = () => {
    setTplEditor(createEmptyEditor());
    setTemplateDialogOpen(true);
    setErrorMsg(null);
  };

  const openEditTemplateDialog = (tpl: IndustryTemplateItem) => {
    setTplEditor({
      id: tpl.id.startsWith("builtin-") ? null : tpl.id,
      code: tpl.code,
      name: tpl.name,
      description: tpl.description,
      icon: tpl.icon,
      defaultWorkspaceType: tpl.defaultWorkspaceType,
      defaultModules: {
        units: tpl.defaultModules?.units ?? true,
        agreements: tpl.defaultModules?.agreements ?? false,
        schedules: tpl.defaultModules?.schedules ?? true,
        assets: tpl.defaultModules?.assets ?? false,
      },
      isActive: tpl.isActive,
      categories:
        tpl.defaultCategories.length > 0
          ? tpl.defaultCategories.map((c) => ({ ...c }))
          : createEmptyEditor().categories,
    });
    setTemplateDialogOpen(true);
    setErrorMsg(null);
  };

  const handleSaveTemplate = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanedCategories = tplEditor.categories
      .map((c) => ({
        name: c.name.trim(),
        kind: c.kind,
        icon: c.icon.trim() || "receipt",
        color: c.color.trim() || "#141413",
      }))
      .filter((c) => c.name.length >= 2);

    if (cleanedCategories.length === 0) {
      setErrorMsg("Add at least one valid category to this template");
      return;
    }

    setSavingTemplate(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const isEdit = Boolean(tplEditor.id);
      const url = isEdit
        ? `/api/v1/admin/templates/${tplEditor.id}`
        : "/api/v1/admin/templates";
      const method = isEdit ? "PATCH" : "POST";
      const payloadBody = isEdit
        ? {
            name: tplEditor.name.trim(),
            description: tplEditor.description.trim(),
            icon: tplEditor.icon.trim() || "layers",
            defaultWorkspaceType: tplEditor.defaultWorkspaceType,
            defaultCategories: cleanedCategories,
            defaultModules: tplEditor.defaultModules,
            isActive: tplEditor.isActive,
          }
        : {
            code: tplEditor.code.trim(),
            name: tplEditor.name.trim(),
            description: tplEditor.description.trim(),
            icon: tplEditor.icon.trim() || "layers",
            defaultWorkspaceType: tplEditor.defaultWorkspaceType,
            defaultCategories: cleanedCategories,
            defaultModules: tplEditor.defaultModules,
            isActive: tplEditor.isActive,
          };

      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await res.json()) as {
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not save template");
        return;
      }

      setBannerMsg(
        isEdit
          ? `Updated template "${tplEditor.name.trim()}"`
          : `Created template "${tplEditor.name.trim()}"`
      );
      setTemplateDialogOpen(false);
      setRefreshTick((n) => n + 1);
    } catch {
      setErrorMsg("Network error saving template");
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleUploadApk = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!apkFile) {
      setErrorMsg("Select an Android .apk file first");
      return;
    }
    setUploadingApk(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", apkFile);
      fd.append("version", apkVersion.trim());
      if (apkNotes.trim()) fd.append("releaseNotes", apkNotes.trim());

      const res = await fetch("/api/v1/admin/releases/android", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const payload = (await res.json()) as {
        data: AndroidReleaseMetadata | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "APK upload failed");
        return;
      }
      setApkMeta(payload.data);
      setApkFile(null);
      if (apkFileInputRef.current) apkFileInputRef.current.value = "";
      setApkNotes("");
      setBannerMsg(
        `Published Android APK v${payload.data.version} (${Math.max(1, Math.round(payload.data.sizeBytes / 1024))} KB)`
      );
    } catch {
      setErrorMsg("Network error uploading Android APK");
    } finally {
      setUploadingApk(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-cobalt px-3 py-1 text-xs font-extrabold text-white">
            <ShieldCheck className="size-3.5" />
            <span>Platform Super Admin</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Platform overview
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Manage tenant plans, AI quotas, and global industry templates.
            Private tenant ledgers remain strictly isolated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview ? (
            <span
              className={`bento-pill inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold ${
                overview.monetizationMode === "FREE_LAUNCH"
                  ? "bg-mint text-[#141413]"
                  : "bg-cobalt text-white"
              }`}
            >
              <CreditCard className="size-4" />
              <span>
                Mode:{" "}
                {overview.monetizationMode === "FREE_LAUNCH"
                  ? "Free Launch"
                  : "Freemium"}
              </span>
            </span>
          ) : null}

          {overview ? (
            <span
              className={`bento-pill inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold ${
                overview.storageDriver === "s3"
                  ? "bg-mint text-[#141413]"
                  : "bg-amber-soft text-[#141413]"
              }`}
            >
              {overview.storageDriver === "s3" ? (
                <Cloud className="size-4" />
              ) : (
                <HardDrive className="size-4" />
              )}
              <span>
                Storage:{" "}
                {overview.storageDriver === "s3" ? "Cloud S3 / R2" : "Local Disk"}
              </span>
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => setCreateTenantOpen(true)}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 text-xs font-extrabold text-white"
          >
            <UserPlus className="size-4" />
            <span>Create Account</span>
          </button>

          <button
            type="button"
            onClick={() => setRefreshTick((n) => n + 1)}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-card px-4 text-xs font-bold text-foreground"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-xs font-bold text-coral-strong">
          {errorMsg}
        </div>
      ) : null}

      {bannerMsg ? (
        <div className="flex items-center gap-2 rounded-2xl border-[1.5px] border-border bg-mint px-4 py-3 text-xs font-bold text-[#141413]">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      ) : null}

      {/* Neo-Bento KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="bento-card bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted-foreground">
              Total Tenants
            </span>
            <Building2 className="size-4 text-cobalt" />
          </div>
          <p className="tabular-nums mt-2 font-display text-3xl font-extrabold text-foreground">
            {overview?.kpis.totalTenants ?? "—"}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
            {overview ? `${overview.kpis.suspendedTenants} suspended` : "Loading"}
          </p>
        </div>

        <div className="bento-card bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted-foreground">
              Workspaces
            </span>
            <Layers className="size-4 text-mint-strong" />
          </div>
          <p className="tabular-nums mt-2 font-display text-3xl font-extrabold text-foreground">
            {overview?.kpis.totalWorkspaces ?? "—"}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
            Shops, godowns & homes
          </p>
        </div>

        <div className="bento-card bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted-foreground">
              Active Users
            </span>
            <Users className="size-4 text-amber-pop" />
          </div>
          <p className="tabular-nums mt-2 font-display text-3xl font-extrabold text-foreground">
            {overview?.kpis.activeUsers ?? "—"}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
            Owners, staff & workers
          </p>
        </div>

        <div className="bento-card bg-mint p-4 text-[#141413]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold">
              {isAiEnabled() ? "AI Calls Used" : "AI Quota"}
            </span>
            <Cpu className="size-4" />
          </div>
          <p className="tabular-nums mt-2 font-display text-3xl font-extrabold">
            {isAiEnabled() ? (overview?.kpis.totalAiCallsUsed ?? "—") : "Off"}
          </p>
          <p className="mt-1 text-[11px] font-bold text-[#141413]/75">
            {isAiEnabled()
              ? overview
                ? `PRO: ${overview.kpis.planBreakdown.PRO} · ENT: ${overview.kpis.planBreakdown.ENTERPRISE}`
                : "Live Gemini usage"
              : "Inactive — AI disabled (ENABLE_AI=false)"}
          </p>
        </div>
      </div>

      {/* Subscription & VIP KPI Strip */}
      {overview ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="bento-card bg-card p-3.5">
            <span className="text-[11px] font-bold text-muted-foreground">
              Active Paid
            </span>
            <p className="tabular-nums mt-1 font-display text-xl font-extrabold text-foreground">
              {overview.kpis.activePaidCount}
            </p>
          </div>
          <div className="bento-card bg-amber-soft/50 p-3.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#141413]">
              <Crown className="size-3.5 text-amber-pop" />
              VIP Free
            </span>
            <p className="tabular-nums mt-1 font-display text-xl font-extrabold text-[#141413]">
              {overview.kpis.vipCompCount}
            </p>
          </div>
          <div className="bento-card bg-card p-3.5">
            <span className="text-[11px] font-bold text-muted-foreground">
              Pending Proofs
            </span>
            <p className="tabular-nums mt-1 font-display text-xl font-extrabold text-coral-strong">
              {overview.kpis.pendingProofsCount}
            </p>
          </div>
          <div className="bento-card bg-card p-3.5">
            <span className="text-[11px] font-bold text-muted-foreground">
              Expiring ≤7d
            </span>
            <p className="tabular-nums mt-1 font-display text-xl font-extrabold text-foreground">
              {overview.kpis.expiringSoonCount}
            </p>
          </div>
          <div className="bento-card col-span-2 bg-mint/35 p-3.5 sm:col-span-1">
            <span className="text-[11px] font-bold text-[#141413]">
              Approved Revenue
            </span>
            <p
              dir="ltr"
              className="tabular-nums mt-1 font-display text-lg font-extrabold text-[#141413]"
            >
              {formatPKR(overview.kpis.approvedRevenuePkr)}
            </p>
          </div>
        </div>
      ) : null}

      {/* Android APK Release Card */}
      <section className="bento-card space-y-4 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint text-[#141413]">
                <Smartphone className="size-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-extrabold text-foreground">
                  Android APK Release
                </h2>
                <p className="text-xs text-muted-foreground">
                  Host the latest signed APK directly from your server for{" "}
                  <code>/download</code>.
                </p>
              </div>
            </div>
          </div>

          {apkMeta?.available ? (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={apkMeta.downloadUrl}
                download
                className="bento-pill bento-press inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-mint px-3 text-xs font-extrabold text-[#141413]"
              >
                <Download className="size-3.5" />
                <span>
                  v{apkMeta.version} (
                  {apkMeta.sizeBytes >= 1024 * 1024
                    ? `${(apkMeta.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
                    : `${Math.max(1, Math.round(apkMeta.sizeBytes / 1024))} KB`}
                  )
                </span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const shareUrl =
                    typeof window !== "undefined"
                      ? `${window.location.origin}/download`
                      : "/download";
                  void navigator.clipboard.writeText(shareUrl).then(() => {
                    setCopiedApkUrl(true);
                    window.setTimeout(() => setCopiedApkUrl(false), 2000);
                  });
                }}
                className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-secondary px-3 text-xs font-bold text-foreground"
              >
                <Copy className="size-3.5" />
                <span>{copiedApkUrl ? "Copied URL!" : "Copy /download URL"}</span>
              </button>
            </div>
          ) : (
            <span className="rounded-full border border-border/40 bg-secondary px-3 py-1 text-xs font-bold text-muted-foreground">
              No APK uploaded yet
            </span>
          )}
        </div>

        <form
          onSubmit={handleUploadApk}
          className="grid grid-cols-1 gap-3 border-t border-border/15 pt-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-2">
            <label
              htmlFor="apk-version"
              className="mb-1 block text-xs font-bold text-foreground"
            >
              Version
            </label>
            <input
              id="apk-version"
              type="text"
              placeholder="Match the APK version, e.g. 1.0.3"
              value={apkVersion}
              onChange={(e) => setApkVersion(e.target.value)}
              required
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-bold text-foreground"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="apk-notes"
              className="mb-1 block text-xs font-bold text-foreground"
            >
              Release Notes (optional)
            </label>
            <input
              id="apk-notes"
              type="text"
              placeholder="e.g. Urdu RTL, QR Tags & Offline Sync"
              value={apkNotes}
              onChange={(e) => setApkNotes(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-xs text-foreground"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="apk-file"
              className="mb-1 block text-xs font-bold text-foreground"
            >
              Signed .apk File (max 150MB)
            </label>
            <input
              ref={apkFileInputRef}
              id="apk-file"
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={(e) => setApkFile(e.target.files?.[0] ?? null)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-2.5 py-2 text-xs text-foreground"
            />
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={uploadingApk || !apkFile || !apkVersion.trim()}
              className="bento-pill bento-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cobalt px-3 text-xs font-extrabold text-white disabled:opacity-50"
            >
              <Upload className="size-3.5" />
              <span>{uploadingApk ? "Uploading..." : "Upload APK"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border-[1.5px] border-border bg-secondary p-1">
          <button
            type="button"
            onClick={() => setTab("tenants")}
            className={`min-h-11 cursor-pointer rounded-xl px-4 font-display text-sm font-bold transition-colors ${
              tab === "tenants"
                ? "border-[1.5px] border-border bg-card text-foreground shadow-[2px_2px_0px_var(--hf-shadow)]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Tenants & Plans
          </button>
          <button
            type="button"
            onClick={() => setTab("billing")}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-4 font-display text-sm font-bold transition-colors ${
              tab === "billing"
                ? "border-[1.5px] border-border bg-card text-foreground shadow-[2px_2px_0px_var(--hf-shadow)]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Billing & Plans</span>
            {(overview?.kpis.pendingProofsCount ?? 0) > 0 ? (
              <span className="rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {overview?.kpis.pendingProofsCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setTab("templates")}
            className={`min-h-11 cursor-pointer rounded-xl px-4 font-display text-sm font-bold transition-colors ${
              tab === "templates"
                ? "border-[1.5px] border-border bg-card text-foreground shadow-[2px_2px_0px_var(--hf-shadow)]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Industry Templates ({templates.length})
          </button>
        </div>

        {tab === "tenants" ? (
          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenant, owner, plan..."
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card ps-10 pe-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
            />
          </div>
        ) : tab === "templates" ? (
          <button
            type="button"
            onClick={openNewTemplateDialog}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 font-display text-sm font-bold text-white"
          >
            <Plus className="size-4" />
            <span>New Template</span>
          </button>
        ) : null}
      </div>

      {/* Tab 1: Tenants & Plans */}
      {tab === "tenants" ? (
        <div className="space-y-3">
          {loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-secondary" />
          ) : filteredTenants.length === 0 ? (
            <div className="bento-card p-8 text-center text-sm text-muted-foreground">
              No matching tenants found.
            </div>
          ) : (
            filteredTenants.map((tenant) => {
              const quotaPct =
                tenant.aiMonthlyQuota > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (tenant.aiCallsUsed / tenant.aiMonthlyQuota) * 100
                      )
                    )
                  : 100;
              return (
                <div
                  key={tenant.id}
                  className={`bento-card p-5 ${
                    tenant.isSuspended ? "border-coral bg-coral/5" : "bg-card"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-extrabold text-foreground">
                          {tenant.name}
                        </h2>
                        <span
                          className={`rounded-full border border-border px-2.5 py-0.5 text-[11px] font-extrabold ${PLAN_BADGE_STYLES[tenant.plan]}`}
                        >
                          {tenant.plan}
                        </span>
                        {tenant.isCompFree ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-amber-pop px-2.5 py-0.5 text-[11px] font-extrabold text-[#141413]">
                            <Crown className="size-3" />
                            <span>
                              VIP FREE ({tenant.compPlan ?? "PRO"})
                            </span>
                          </span>
                        ) : null}
                        {tenant.currentPeriodEnd ? (
                          <span className="rounded-full border border-border/35 bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                            {tenant.subscriptionStatus} · Ends{" "}
                            {formatShortDate(tenant.currentPeriodEnd)}
                          </span>
                        ) : null}
                        {tenant.isSuspended ? (
                          <span className="rounded-full border border-border bg-coral px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                            Suspended
                          </span>
                        ) : null}
                      </div>
                      {tenant.isCompFree && tenant.compNote ? (
                        <p className="mt-1 text-[11px] font-bold text-amber-pop">
                          VIP Note: {tenant.compNote}
                          {tenant.compExpiresAt
                            ? ` · Expires ${formatShortDate(tenant.compExpiresAt)}`
                            : " · Lifetime"}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        Owner:{" "}
                        <strong className="text-foreground">
                          {tenant.ownerName}
                        </strong>{" "}
                        ({tenant.ownerContact}) · {tenant.workspaceCount}{" "}
                        workspaces · {tenant.activeMemberCount} members
                      </p>

                      {/* AI Quota Bar */}
                      <div className="mt-3 max-w-sm">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-muted-foreground">
                            Monthly AI Quota
                          </span>
                          <span className="tabular-nums text-foreground">
                            {tenant.aiCallsUsed} / {tenant.aiMonthlyQuota} calls
                          </span>
                        </div>
                        <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full border border-border/50 bg-secondary">
                          <div
                            className={`h-full transition-all ${
                              quotaPct >= 90 ? "bg-coral" : "bg-mint"
                            }`}
                            style={{ width: `${quotaPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openTenantEditor(tenant)}
                        className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-secondary px-3.5 text-xs font-bold text-foreground"
                      >
                        <Sparkles className="size-3.5" />
                        <span>Plan & Quota</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingTenant}
                        onClick={() =>
                          void patchTenant(
                            tenant.id,
                            { isSuspended: !tenant.isSuspended },
                            tenant.isSuspended
                              ? `Reactivated "${tenant.name}"`
                              : `Suspended "${tenant.name}"`
                          )
                        }
                        className={`bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold ${
                          tenant.isSuspended
                            ? "bg-mint text-[#141413]"
                            : "bg-coral text-white"
                        }`}
                      >
                        <Ban className="size-3.5" />
                        <span>
                          {tenant.isSuspended ? "Reactivate" : "Suspend"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === "billing" ? (
        <AdminBillingTab
          onChanged={() => setRefreshTick((n) => n + 1)}
          onBanner={(msg) => setBannerMsg(msg || null)}
          onError={(msg) => setErrorMsg(msg || null)}
        />
      ) : (
        /* Tab 3: Industry Templates */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {templates.map((tpl) => (
            <div key={tpl.id} className="bento-card flex flex-col bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-extrabold text-foreground">
                      {tpl.name}
                    </h2>
                    <span className="rounded-full border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                      {tpl.code}
                    </span>
                    <span
                      className={`rounded-full border border-border px-2 py-0.5 text-[10px] font-extrabold ${
                        tpl.isActive
                          ? "bg-mint text-[#141413]"
                          : "bg-coral/20 text-coral-strong"
                      }`}
                    >
                      {tpl.isActive ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {tpl.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openEditTemplateDialog(tpl)}
                  aria-label={`Edit ${tpl.name}`}
                  className="bento-pill bento-press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-secondary text-foreground"
                >
                  <Edit3 className="size-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {tpl.defaultCategories.map((cat) => (
                  <span
                    key={`${tpl.code}-${cat.name}`}
                    className="rounded-full border border-border/30 bg-background px-2.5 py-0.5 text-[11px] font-semibold text-foreground"
                  >
                    {cat.name}
                  </span>
                ))}
              </div>

              <p className="mt-auto pt-3 text-[11px] font-semibold text-muted-foreground">
                Default Type: {tpl.defaultWorkspaceType} ·{" "}
                {tpl.defaultCategories.length} categories
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Tenant Plan & AI Quota Dialog */}
      <Dialog
        open={Boolean(editingTenant)}
        onOpenChange={(v) => {
          if (!v) setEditingTenant(null);
        }}
      >
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              Edit Tenant Plan & Quota
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {editingTenant?.name} — adjust subscription tier or monthly AI
              budget.
            </DialogDescription>
          </DialogHeader>

          {editingTenant ? (
            <div className="mt-3 space-y-4">
              <div>
                <label
                  htmlFor="admin-tenant-plan"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Subscription Plan
                </label>
                <select
                  id="admin-tenant-plan"
                  value={tenantPlan}
                  onChange={(e) => {
                    const nextPlan = e.target.value as TenantPlan;
                    setTenantPlan(nextPlan);
                    const defaultQuota =
                      nextPlan === "ENTERPRISE"
                        ? 10000
                        : nextPlan === "PRO"
                          ? 1000
                          : 100;
                    setTenantQuota(String(defaultQuota));
                  }}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                >
                  <option value="FREE">FREE</option>
                  <option value="PRO">PRO</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-tenant-quota"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Monthly Live AI Calls Quota
                </label>
                <input
                  id="admin-tenant-quota"
                  type="number"
                  min={0}
                  max={100000}
                  value={tenantQuota}
                  onChange={(e) => setTenantQuota(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-bold text-foreground"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Currently used: {editingTenant.aiCallsUsed} calls. When
                  exceeded, users gracefully fall back to the free local parser.
                </p>
              </div>

              {/* VIP / Comp Free Override */}
              <div className="space-y-3 rounded-2xl border-[1.5px] border-border bg-amber-soft/45 p-3.5">
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-display text-xs font-extrabold text-foreground">
                    <Crown className="size-4 text-amber-pop" />
                    <span>VIP / Comp Free Access (Rs. 0)</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={tenantCompFree}
                    onChange={(e) => setTenantCompFree(e.target.checked)}
                    className="size-5 accent-cobalt"
                  />
                </label>

                {tenantCompFree ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="edit-vip-plan"
                          className="mb-1 block text-[11px] font-bold text-foreground"
                        >
                          VIP Tier
                        </label>
                        <select
                          id="edit-vip-plan"
                          value={tenantCompPlan}
                          onChange={(e) =>
                            setTenantCompPlan(
                              e.target.value as "PRO" | "ENTERPRISE"
                            )
                          }
                          className="min-h-10 w-full rounded-lg border border-border bg-card px-2 text-xs font-bold text-foreground"
                        >
                          <option value="PRO">PRO</option>
                          <option value="ENTERPRISE">ENTERPRISE</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="edit-vip-expiry"
                          className="mb-1 block text-[11px] font-bold text-foreground"
                        >
                          Expires (blank = Lifetime)
                        </label>
                        <input
                          id="edit-vip-expiry"
                          type="date"
                          value={tenantCompExpires}
                          onChange={(e) => setTenantCompExpires(e.target.value)}
                          className="min-h-10 w-full rounded-lg border border-border bg-card px-2 text-xs text-foreground"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="edit-vip-note"
                        className="mb-1 block text-[11px] font-bold text-foreground"
                      >
                        VIP Reason / Note
                      </label>
                      <input
                        id="edit-vip-note"
                        type="text"
                        placeholder="e.g. Family / Founding Beta Shop"
                        value={tenantCompNote}
                        onChange={(e) => setTenantCompNote(e.target.value)}
                        className="min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingTenant}
                  onClick={() =>
                    void patchTenant(
                      editingTenant.id,
                      { resetAiUsage: true },
                      `Reset AI usage counter for "${editingTenant.name}"`
                    )
                  }
                  className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-amber-pop px-3.5 text-xs font-extrabold text-[#141413]"
                >
                  Reset AI Usage to 0
                </button>

                <button
                  type="button"
                  disabled={savingTenant}
                  onClick={() =>
                    void patchTenant(
                      editingTenant.id,
                      {
                        plan: tenantPlan,
                        aiMonthlyQuota: Math.max(0, Number(tenantQuota) || 0),
                        isCompFree: tenantCompFree,
                        compPlan: tenantCompFree ? tenantCompPlan : null,
                        compNote: tenantCompFree
                          ? tenantCompNote.trim() || null
                          : null,
                        compExpiresAt:
                          tenantCompFree && tenantCompExpires
                            ? new Date(
                                `${tenantCompExpires}T23:59:59.000Z`
                              ).toISOString()
                            : null,
                      },
                      `Saved plan & VIP settings for "${editingTenant.name}"`
                    )
                  }
                  className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-5 text-xs font-bold text-white"
                >
                  {savingTenant ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Direct Tenant / VIP Account Creator */}
      <CreateTenantDialog
        open={createTenantOpen}
        onOpenChange={setCreateTenantOpen}
        templates={templates}
        onCreated={() => {
          setBannerMsg("New customer account created");
          setRefreshTick((n) => n + 1);
        }}
      />

      {/* Template Create/Edit Dialog */}
      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="bento-card max-h-[90vh] max-w-xl overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {tplEditor.id ? "Edit Industry Template" : "New Industry Template"}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Configure reusable starter categories for any shop, workshop, or
              household model.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTemplate} className="mt-3 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="tpl-code"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Template Code
                </label>
                <input
                  id="tpl-code"
                  type="text"
                  disabled={Boolean(tplEditor.id)}
                  placeholder="e.g. AUTO_WORKSHOP"
                  value={tplEditor.code}
                  onChange={(e) =>
                    setTplEditor((prev) => ({ ...prev, code: e.target.value }))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold uppercase text-foreground disabled:opacity-60"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="tpl-type"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Default Workspace Type
                </label>
                <select
                  id="tpl-type"
                  value={tplEditor.defaultWorkspaceType}
                  onChange={(e) =>
                    setTplEditor((prev) => ({
                      ...prev,
                      defaultWorkspaceType: e.target.value as WorkspaceType,
                    }))
                  }
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-bold text-foreground"
                >
                  {WORKSPACE_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="tpl-name"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                Display Name
              </label>
              <input
                id="tpl-name"
                type="text"
                placeholder="e.g. Auto Spare Parts & Workshop"
                value={tplEditor.name}
                onChange={(e) =>
                  setTplEditor((prev) => ({ ...prev, name: e.target.value }))
                }
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
                required
              />
            </div>

            <div>
              <label
                htmlFor="tpl-desc"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                Description
              </label>
              <textarea
                id="tpl-desc"
                rows={2}
                value={tplEditor.description}
                onChange={(e) =>
                  setTplEditor((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                className="w-full rounded-xl border-[1.5px] border-border bg-background p-3 text-sm text-foreground"
                required
              />
            </div>

            <div className="space-y-2 rounded-2xl border-[1.5px] border-border/30 bg-secondary/35 p-3">
              <p className="text-xs font-extrabold text-foreground">
                Default Enabled Modules
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                {(
                  [
                    { key: "units", label: "Stock & Units" },
                    { key: "agreements", label: "Workers / Partners" },
                    { key: "schedules", label: "Recurring Schedules" },
                    { key: "assets", label: "Assets & Leases" },
                  ] as const
                ).map((m) => (
                  <label
                    key={m.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg bg-card px-2.5 py-2"
                  >
                    <input
                      type="checkbox"
                      checked={tplEditor.defaultModules[m.key]}
                      onChange={(e) =>
                        setTplEditor((prev) => ({
                          ...prev,
                          defaultModules: {
                            ...prev.defaultModules,
                            [m.key]: e.target.checked,
                          },
                        }))
                      }
                      className="size-4 accent-cobalt"
                    />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-foreground">
              <input
                type="checkbox"
                checked={tplEditor.isActive}
                onChange={(e) =>
                  setTplEditor((prev) => ({
                    ...prev,
                    isActive: e.target.checked,
                  }))
                }
                className="size-4 accent-cobalt"
              />
              <span>Active (visible in Workspace Template Switcher)</span>
            </label>

            {/* Default Categories Editor */}
            <div className="space-y-2 rounded-2xl border-[1.5px] border-border bg-secondary/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-foreground">
                  Default Categories ({tplEditor.categories.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTplEditor((prev) => ({
                      ...prev,
                      categories: [
                        ...prev.categories,
                        {
                          name: "",
                          kind: "EXPENSE",
                          icon: "receipt",
                          color: "#FF5C35",
                        },
                      ],
                    }))
                  }
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                >
                  <Plus className="size-3.5" />
                  <span>Add Category</span>
                </button>
              </div>

              <div className="space-y-2">
                {tplEditor.categories.map((cat, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Category name"
                      value={cat.name}
                      onChange={(e) =>
                        setTplEditor((prev) => ({
                          ...prev,
                          categories: prev.categories.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          ),
                        }))
                      }
                      className="min-h-10 min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
                      required
                    />
                    <select
                      value={cat.kind}
                      onChange={(e) =>
                        setTplEditor((prev) => ({
                          ...prev,
                          categories: prev.categories.map((item, i) =>
                            i === idx
                              ? { ...item, kind: e.target.value as CategoryKind }
                              : item
                          ),
                        }))
                      }
                      className="min-h-10 rounded-lg border border-border bg-card px-2 text-xs font-bold text-foreground"
                    >
                      {CATEGORY_KIND_OPTIONS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={tplEditor.categories.length <= 1}
                      onClick={() =>
                        setTplEditor((prev) => ({
                          ...prev,
                          categories: prev.categories.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove category"
                      className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-coral-strong disabled:opacity-40"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTemplateDialogOpen(false)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTemplate}
                className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                {savingTemplate ? "Saving..." : "Save Template"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
