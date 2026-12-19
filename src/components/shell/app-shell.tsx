"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpenText,
  Box,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Home,
  Layers,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  Store,
  Sun,
  User,
  Users,
  Warehouse,
} from "lucide-react";
import type { WorkspaceType } from "@/generated/prisma/client";
import { ROLE_LABELS, WORKSPACE_TYPE_LABELS } from "@/lib/mock-workspaces";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import type { I18nKey } from "@/lib/i18n";
import { QuickAddSheet } from "@/components/shell/quick-add-sheet";
import { NewWorkspaceDialog } from "@/components/shell/new-workspace-dialog";
import { OfflineSyncBanner } from "@/components/shell/offline-sync-banner";
import { ApplyTemplateDialog } from "@/components/shell/apply-template-dialog";

interface NavItem {
  href: string;
  labelKey: I18nKey;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { href: "/", labelKey: "nav.home", icon: Home },
  { href: "/ledger", labelKey: "nav.ledger", icon: BookOpenText },
  { href: "/units", labelKey: "nav.units", icon: Box },
  { href: "/people", labelKey: "nav.people", icon: Users },
];

const DESKTOP_NAV: NavItem[] = [
  ...PRIMARY_NAV,
  { href: "/plan", labelKey: "nav.plan", icon: CalendarClock },
];

const AUTH_ROUTES = new Set(["/login", "/register"]);
const STANDALONE_PUBLIC_ROUTES = new Set(["/welcome", "/download"]);

function WorkspaceIcon({
  type,
  className,
}: {
  type: WorkspaceType;
  className?: string;
}) {
  if (type === "BUSINESS") return <Store className={className} />;
  if (type === "BRANCH") return <Building2 className={className} />;
  if (type === "GODOWN") return <Warehouse className={className} />;
  if (type === "HOME") return <Home className={className} />;
  return <User className={className} />;
}

export function BrandMark() {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint text-[#141413] shadow-[2px_2px_0px_var(--hf-shadow)]">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="7" height="16" rx="2" fill="currentColor" />
        <rect x="14" y="4" width="7" height="7" rx="2" fill="currentColor" />
        <rect x="14" y="13" width="7" height="7" rx="2" fill="#3B5BFF" />
      </svg>
    </span>
  );
}

function WorkspaceSwitcherPill({
  onOpenNewWorkspace,
  onOpenApplyTemplate,
}: {
  onOpenNewWorkspace: () => void;
  onOpenApplyTemplate: () => void;
}) {
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    setActiveWorkspaceId,
    logout,
  } = useWorkspace();
  const { t } = useLanguage();
  const canApplyTemplate = activeWorkspace?.role === "PRIMARY_OWNER";
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleSelect = (id: string) => {
    setActiveWorkspaceId(id);
    setOpen(false);
  };

  if (!activeWorkspace) {
    return (
      <button
        type="button"
        onClick={onOpenNewWorkspace}
        className="bento-pill bento-press flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-mint px-4 font-display text-sm font-bold text-[#141413]"
      >
        <Plus className="size-4" />
        <span>New Workspace</span>
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 sm:max-w-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="bento-pill bento-press flex min-h-11 w-full max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-full bg-card ps-2 pe-2.5 text-start sm:gap-2.5 sm:ps-2.5 sm:pe-3.5"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-mint text-[#141413]">
          <WorkspaceIcon type={activeWorkspace.type} className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-sm font-bold leading-tight text-foreground">
            {activeWorkspace.name}
          </span>
        </span>
        <span className="hidden rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground sm:inline-block">
          {WORKSPACE_TYPE_LABELS[activeWorkspace.type]}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 text-foreground transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Switch workspace"
          className="bento-card absolute top-[calc(100%+8px)] start-0 z-40 w-80 p-2"
        >
          <p className="px-2.5 pt-1 pb-2 text-xs font-semibold text-muted-foreground">
            {t("nav.yourWorkspaces")}
          </p>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {workspaces.map((ws) => {
              const isSelected = ws.id === activeWorkspaceId;
              return (
                <button
                  key={ws.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(ws.id)}
                  className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-start transition-colors ${
                    isSelected
                      ? "border-[1.5px] border-border bg-mint text-[#141413]"
                      : "hover:bg-secondary text-foreground"
                  }`}
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border ${
                      isSelected
                        ? "bg-white text-[#141413]"
                        : "bg-secondary text-foreground"
                    }`}
                  >
                    <WorkspaceIcon type={ws.type} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-sm font-bold">
                      {ws.name}
                    </span>
                    <span
                      className={`block text-xs ${
                        isSelected
                          ? "text-[#141413]/75"
                          : "text-muted-foreground"
                      }`}
                    >
                      {ROLE_LABELS[ws.role]}
                    </span>
                  </span>
                  {isSelected ? <Check className="size-4 shrink-0" /> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-2 space-y-1.5 border-t border-border/15 pt-2">
            {canApplyTemplate ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenApplyTemplate();
                }}
                className="bento-press flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-mint/30"
              >
                <Layers className="size-4 text-cobalt" />
                <span>{t("nav.applyTemplate")}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenNewWorkspace();
              }}
              className="bento-press flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-border bg-secondary/70 px-3 text-xs font-bold text-foreground hover:bg-secondary"
            >
              <Plus className="size-4" />
              <span>{t("nav.newWorkspace")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void logout();
              }}
              className="bento-press flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border/40 bg-coral/10 px-3 text-xs font-bold text-coral-strong hover:bg-coral/20 md:hidden"
            >
              <LogOut className="size-3.5" />
              <span>{t("nav.signOut")}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ShellLoadingSkeleton() {
  return (
    <div className="min-h-screen w-full bg-background p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="h-11 w-56 animate-pulse rounded-full bg-secondary" />
          <div className="h-11 w-24 animate-pulse rounded-xl bg-secondary" />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-56 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-7" />
          <div className="h-56 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-5" />
          <div className="h-52 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-5" />
          <div className="h-52 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card lg:col-span-7" />
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    authStatus,
    currentUser,
    activeWorkspace,
    openQuickAdd,
    logout,
    theme,
    toggleTheme,
  } = useWorkspace();
  const { locale, toggleLocale, t } = useLanguage();
  const [collapsed, setCollapsed] = React.useState(false);
  const [newWorkspaceOpen, setNewWorkspaceOpen] = React.useState(false);
  const [applyTemplateOpen, setApplyTemplateOpen] = React.useState(false);

  const isContributorOnly = activeWorkspace?.role === "CONTRIBUTOR";
  const isCustodianOnly = activeWorkspace?.role === "CUSTODIAN";

  React.useEffect(() => {
    if (authStatus !== "authenticated" || !activeWorkspace) return;
    if (pathname.startsWith("/admin") || pathname.startsWith("/settings")) return;

    if (isContributorOnly && pathname !== "/") {
      router.replace("/");
    } else if (
      isCustodianOnly &&
      (pathname.startsWith("/units") ||
        pathname.startsWith("/plan") ||
        pathname.startsWith("/people"))
    ) {
      router.replace("/");
    }
  }, [authStatus, activeWorkspace, isContributorOnly, isCustodianOnly, pathname, router]);

  const isAuthPage = AUTH_ROUTES.has(pathname);
  const isStandalonePublic = STANDALONE_PUBLIC_ROUTES.has(pathname);

  if (isStandalonePublic) {
    return <>{children}</>;
  }

  if (pathname === "/" && authStatus !== "authenticated") {
    return <>{children}</>;
  }

  if (isAuthPage) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <div>
              <span className="block font-display text-lg font-extrabold tracking-tight text-foreground">
                HisaabFlow
              </span>
              <span className="block text-[11px] font-medium text-muted-foreground">
                {t("common.businessHomeOs")}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label="Toggle English or Urdu language"
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-mint px-3 text-xs font-extrabold text-[#141413]"
            >
              {locale === "en" ? "اردو" : "EN"}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "light" ? "Switch to dark mode" : "Switch to light mode"
              }
              className="bento-pill bento-press flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl bg-card text-foreground hover:bg-secondary"
            >
              {theme === "light" ? (
                <Moon className="size-5" />
              ) : (
                <Sun className="size-5" />
              )}
            </button>
          </div>
        </div>
        {children}
      </div>
    );
  }

  if (authStatus === "loading" || authStatus === "unauthenticated") {
    return <ShellLoadingSkeleton />;
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Collapsible Left Rail */}
      <aside
        aria-label="Primary navigation"
        className={`print-hide sticky top-0 hidden h-screen shrink-0 flex-col border-e-[1.5px] border-border bg-sidebar transition-[width] duration-200 md:flex ${
          collapsed ? "w-[82px]" : "w-64"
        }`}
      >
        <div
          className={`flex h-18 items-center border-b-[1.5px] border-border/15 px-4 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
          >
            <BrandMark />
            {!collapsed ? (
              <div className="min-w-0">
                <span className="block font-display text-lg font-extrabold tracking-tight text-foreground">
                  HisaabFlow
                </span>
                <span className="block text-[11px] font-medium text-muted-foreground">
                  {t("common.businessHomeOs")}
                </span>
              </div>
            ) : null}
          </Link>

          {!collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse navigation rail"
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <PanelLeftClose className="size-5" />
            </button>
          ) : null}
        </div>

        {!isContributorOnly ? (
          <div className="px-3 pt-4">
            <button
              type="button"
              onClick={() => openQuickAdd()}
              className={`bento-pill bento-press flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cobalt font-display text-sm font-bold text-white hover:bg-cobalt/90 ${
                collapsed ? "px-0" : "px-3.5"
              }`}
              aria-label="Quick Add"
            >
              <Plus className="size-5 shrink-0" />
              {!collapsed ? <span>{t("nav.quickAdd")}</span> : null}
            </button>
          </div>
        ) : null}

        <nav className="mt-5 flex-1 space-y-2 px-3">
          {(isContributorOnly
            ? PRIMARY_NAV.slice(0, 1)
            : isCustodianOnly
              ? PRIMARY_NAV.slice(0, 2)
              : DESKTOP_NAV
          ).map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const label = t(item.labelKey);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? label : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : ""
                } ${
                  active
                    ? "bento-pill bg-mint text-[#141413]"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                <Icon className="size-5 shrink-0" />
                {!collapsed ? <span>{label}</span> : null}
              </Link>
            );
          })}

          {currentUser?.isSuperAdmin ? (
            <Link
              href="/admin"
              title={collapsed ? t("nav.admin") : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
                collapsed ? "justify-center px-0" : ""
              } ${
                isActive("/admin")
                  ? "bento-pill bg-cobalt text-white"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <ShieldCheck className="size-5 shrink-0" />
              {!collapsed ? <span>{t("nav.admin")}</span> : null}
            </Link>
          ) : null}
        </nav>

        <div className="space-y-2 border-t-[1.5px] border-border/15 p-3">
          {collapsed ? (
            <>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand navigation rail"
                className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <PanelLeftOpen className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl text-coral-strong hover:bg-coral/10"
              >
                <LogOut className="size-5" />
              </button>
            </>
          ) : (
            <div className="rounded-xl border-[1.5px] border-border/20 bg-secondary/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-display text-xs font-bold text-foreground">
                  {currentUser?.name}
                </p>
                {currentUser?.isSuperAdmin ? (
                  <span
                    title="Platform Super Admin"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cobalt px-2 py-0.5 text-[10px] font-bold text-white"
                  >
                    <ShieldCheck className="size-3" />
                    <span>Admin</span>
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {currentUser?.email ?? currentUser?.phone}
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <Link
                  href="/settings"
                  className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-border text-xs font-bold ${
                    isActive("/settings")
                      ? "bg-mint text-[#141413]"
                      : "bg-card text-foreground hover:bg-secondary"
                  }`}
                >
                  <Settings className="size-3.5" />
                  <span>{t("nav.settings")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-border bg-card text-xs font-bold text-coral-strong hover:bg-coral/15"
                >
                  <LogOut className="size-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="print-hide sticky top-0 z-30 border-b-[1.5px] border-border/15 bg-background/90 backdrop-blur-md">
          <div className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
              <Link
                href="/"
                className="shrink-0 md:hidden"
                aria-label="HisaabFlow Home"
              >
                <BrandMark />
              </Link>
              <WorkspaceSwitcherPill
                onOpenNewWorkspace={() => setNewWorkspaceOpen(true)}
                onOpenApplyTemplate={() => setApplyTemplateOpen(true)}
              />
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <OfflineSyncBanner variant="inline" />

              <button
                type="button"
                onClick={toggleLocale}
                aria-label={
                  locale === "en" ? "Switch to Urdu" : "Switch to English"
                }
                className="bento-pill bento-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-mint px-2.5 text-xs font-extrabold text-[#141413]"
              >
                <span>{locale === "en" ? "اردو" : "EN"}</span>
              </button>

              {currentUser?.isSuperAdmin ? (
                <Link
                  href="/admin"
                  aria-label="Super Admin Console"
                  className={`bento-pill bento-press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold md:hidden ${
                    pathname.startsWith("/admin")
                      ? "bg-cobalt text-white"
                      : "bg-card text-foreground hover:bg-secondary"
                  }`}
                >
                  <ShieldCheck className="size-4" />
                  <span className="hidden sm:inline">{t("nav.admin")}</span>
                </Link>
              ) : null}
              {!isContributorOnly && !isCustodianOnly ? (
                <Link
                  href="/plan"
                  aria-label="Plan and Assets"
                  className={`bento-pill bento-press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold md:hidden ${
                    pathname.startsWith("/plan")
                      ? "bg-mint text-[#141413]"
                      : "bg-card text-foreground hover:bg-secondary"
                  }`}
                >
                  <CalendarClock className="size-4" />
                  <span className="hidden sm:inline">{t("nav.planShort")}</span>
                </Link>
              ) : null}

              <Link
                href="/settings"
                aria-label="Account and Settings"
                className={`bento-pill bento-press flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-foreground ${
                  pathname.startsWith("/settings")
                    ? "bg-mint text-[#141413]"
                    : "bg-card hover:bg-secondary"
                }`}
              >
                <Settings className="size-5" />
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === "light"
                    ? "Switch to dark mode"
                    : "Switch to light mode"
                }
                className="bento-pill bento-press flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-card text-foreground hover:bg-secondary"
              >
                {theme === "light" ? (
                  <Moon className="size-5" />
                ) : (
                  <Sun className="size-5" />
                )}
              </button>
            </div>
          </div>
          <OfflineSyncBanner variant="mobile-strip" autoSync={false} />
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile 5-Item Thumb-Friendly Bottom Bar */}
      {!isContributorOnly ? (
        <nav
          aria-label="Mobile navigation"
          className="print-hide fixed inset-x-0 bottom-0 z-40 border-t-[1.5px] border-border bg-card/95 backdrop-blur-md md:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 items-center gap-1 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            {PRIMARY_NAV.slice(0, 2).map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-mint text-[#141413]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="size-5" />
                  <span className="max-w-full truncate">{t(item.labelKey)}</span>
                </Link>
              );
            })}

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => openQuickAdd()}
                aria-label={t("nav.quickAdd")}
                className="bento-pill bento-press -mt-5 flex size-14 cursor-pointer items-center justify-center rounded-2xl bg-cobalt text-white"
              >
                <Plus className="size-7 stroke-[2.5]" />
              </button>
            </div>

            {PRIMARY_NAV.slice(2).map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-mint text-[#141413]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="size-5" />
                  <span className="max-w-full truncate">{t(item.labelKey)}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      <QuickAddSheet />
      <NewWorkspaceDialog
        open={newWorkspaceOpen}
        onOpenChange={setNewWorkspaceOpen}
      />
      <ApplyTemplateDialog
        open={applyTemplateOpen}
        onOpenChange={setApplyTemplateOpen}
      />
    </div>
  );
}
