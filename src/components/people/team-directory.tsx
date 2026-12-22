"use client";

import * as React from "react";
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Phone,
  Shield,
  UserMinus,
  UserPlus,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { InviteLinksPanel } from "@/components/people/invite-links-panel";
import type { WorkspaceRole } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getRoleLabel } from "@/lib/i18n";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";

interface MemberDTO {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  scopeNote: string | null;
  canViewProfit: boolean;
  isActive: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    isActive: boolean;
  };
}

const ALL_ROLES: WorkspaceRole[] = [
  "PRIMARY_OWNER",
  "CO_OWNER",
  "PARTNER",
  "MANAGER",
  "SALESMAN",
  "CUSTODIAN",
  "CONTRIBUTOR",
];

function roleBadgeStyle(role: WorkspaceRole): string {
  switch (role) {
    case "PRIMARY_OWNER":
      return "bg-mint text-[#141413]";
    case "CO_OWNER":
    case "PARTNER":
      return "bg-cobalt text-white";
    case "MANAGER":
    case "SALESMAN":
      return "bg-amber-pop text-[#141413]";
    case "CUSTODIAN":
      return "bg-coral/20 text-coral-strong dark:bg-coral/25 dark:text-coral";
    case "CONTRIBUTOR":
      return "bg-secondary text-foreground";
  }
}

const HOME_ROLES: WorkspaceRole[] = [
  "PRIMARY_OWNER",
  "CO_OWNER",
  "MANAGER",
  "CUSTODIAN",
];

function AddMemberDrawer({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  isHomeMode,
  canAssignPrimaryOwner,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName: string;
  isHomeMode: boolean;
  canAssignPrimaryOwner: boolean;
  onAdded: (member: MemberDTO) => void;
}) {
  const { locale, t } = useLanguage();
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [role, setRole] = React.useState<WorkspaceRole>(
    isHomeMode ? "CO_OWNER" : "MANAGER"
  );
  const [scopeNote, setScopeNote] = React.useState("");
  const [canViewProfit, setCanViewProfit] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const baseRoles = isHomeMode ? HOME_ROLES : ALL_ROLES;
  const assignableRoles = canAssignPrimaryOwner
    ? baseRoles
    : baseRoles.filter((r) => r !== "PRIMARY_OWNER");

  const showProfitToggle =
    !isHomeMode && (role === "CO_OWNER" || role === "PARTNER");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!phone.trim() && !email.trim()) {
      setErrorMsg("Enter a phone number or email address");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/members`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          password: password || undefined,
          role,
          scopeNote: scopeNote.trim() || undefined,
          canViewProfit: showProfitToggle ? canViewProfit : false,
        }),
      });

      const payload = (await res.json()) as {
        data: MemberDTO | null;
        error: { message: string } | null;
      };

      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not add member");
        return;
      }

      onAdded(payload.data);
      setName("");
      setPhone("");
      setEmail("");
      setPassword("");
      setScopeNote("");
      setCanViewProfit(false);
      onOpenChange(false);
    } catch {
      setErrorMsg("Network error while adding member");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full max-w-md border-s-[1.5px] border-border bg-card p-0"
      >
        <SheetHeader className="border-b border-border/15 px-5 pt-5 pb-4 text-start">
          <SheetTitle className="font-display text-xl font-extrabold text-foreground">
            {t("team.addDrawerTitle")}
          </SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {t("team.addDrawerDesc")} {workspaceName}.
          </SheetDescription>
        </SheetHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5"
        >
          <div>
            <label
              htmlFor="member-name"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("team.fullName")}
            </label>
            <input
              id="member-name"
              type="text"
              placeholder={
                isHomeMode
                  ? t("team.homeNamePlaceholder")
                  : t("team.fullNamePlaceholder")
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="member-phone"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("team.phoneNumber")}
              </label>
              <input
                id="member-phone"
                type="tel"
                placeholder="+92300..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>

            <div>
              <label
                htmlFor="member-email"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("team.emailOptional")}
              </label>
              <input
                id="member-email"
                type="email"
                placeholder="name@shop.pk"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="member-password"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("team.starterPassword")}
            </label>
            <input
              id="member-password"
              type="password"
              placeholder={t("auth.minPasswordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
            />
          </div>

          <div>
            <label
              htmlFor="member-role"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("team.workspaceRole")}
            </label>
            <select
              id="member-role"
              value={role}
              onChange={(e) => setRole(e.target.value as WorkspaceRole)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-semibold text-foreground focus:outline-2 focus:outline-cobalt"
            >
              {assignableRoles.map((r) => (
                <option key={r} value={r}>
                  {getRoleLabel(locale, r)}
                </option>
              ))}
            </select>
          </div>

          {showProfitToggle ? (
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border-[1.5px] border-border bg-secondary/60 px-3.5 py-2.5">
              <div>
                <span className="block text-sm font-bold text-foreground">
                  {t("team.allowProfitTitle")}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t("team.allowProfitDesc")}
                </span>
              </div>
              <input
                type="checkbox"
                checked={canViewProfit}
                onChange={(e) => setCanViewProfit(e.target.checked)}
                className="size-5 accent-[#3B5BFF]"
              />
            </label>
          ) : null}

          <div>
            <label
              htmlFor="member-scope"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t("team.scopeNote")}
            </label>
            <input
              id="member-scope"
              type="text"
              placeholder={
                isHomeMode
                  ? t("team.homeScopePlaceholder")
                  : t("team.scopePlaceholder")
              }
              value={scopeNote}
              onChange={(e) => setScopeNote(e.target.value)}
              className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
            />
          </div>

          {errorMsg ? (
            <p className="text-sm font-semibold text-coral-strong" role="alert">
              {errorMsg}
            </p>
          ) : null}

          <div className="mt-auto flex items-center justify-end gap-2 pt-3">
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
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
            >
              <Check className="size-4" />
              <span>
                {submitting ? t("common.adding") : t("team.saveMember")}
              </span>
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function TeamDirectory() {
  const { activeWorkspace, currentUser } = useWorkspace();
  const { locale, t } = useLanguage();
  const [members, setMembers] = React.useState<MemberDTO[]>([]);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = React.useState<string | null>(
    null
  );
  const [forbidden, setForbidden] = React.useState(false);
  const [canManage, setCanManage] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = React.useState(false);
  const [resetTarget, setResetTarget] = React.useState<MemberDTO | null>(null);
  const [tempPassword, setTempPassword] = React.useState("");
  const [resettingPw, setResettingPw] = React.useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = React.useState<string | null>(
    null
  );
  const [busyMemberId, setBusyMemberId] = React.useState<string | null>(null);

  const workspaceId = activeWorkspace?.id ?? null;

  React.useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;

    fetch(`/api/v1/workspaces/${workspaceId}/members`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 403) {
          setForbidden(true);
          setMembers([]);
          setCanManage(false);
          setErrorMsg(null);
          setLoadedWorkspaceId(workspaceId);
          return;
        }

        const payload = (await res.json()) as {
          data: MemberDTO[] | null;
          error: { message: string } | null;
          meta?: { canManageMembers?: boolean };
        };

        if (cancelled) return;
        if (!res.ok || !payload.data) {
          setForbidden(false);
          setErrorMsg(payload.error?.message ?? "Could not load team members");
          setLoadedWorkspaceId(workspaceId);
          return;
        }

        setForbidden(false);
        setErrorMsg(null);
        setMembers(payload.data);
        setCanManage(Boolean(payload.meta?.canManageMembers));
        setLoadedWorkspaceId(workspaceId);
      })
      .catch(() => {
        if (cancelled) return;
        setForbidden(false);
        setErrorMsg("Network error loading team directory");
        setLoadedWorkspaceId(workspaceId);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const loading = Boolean(workspaceId) && loadedWorkspaceId !== workspaceId;

  if (!activeWorkspace) {
    return (
      <section className="bento-card p-6 text-center">
        <p className="font-display text-lg font-bold text-foreground">
          {t("common.selectWorkspace")}
        </p>
      </section>
    );
  }

  const canAssignPrimaryOwner =
    activeWorkspace.role === "PRIMARY_OWNER";

  const updateMember = async (
    memberId: string,
    patch: {
      role?: WorkspaceRole;
      canViewProfit?: boolean;
      isActive?: boolean;
    }
  ) => {
    setBusyMemberId(memberId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/members/${memberId}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );

      const payload = (await res.json()) as {
        data: MemberDTO | null;
        error: { message: string } | null;
      };

      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not update member");
        return;
      }

      const updated = payload.data;
      setMembers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch {
      setErrorMsg("Network error updating member");
    } finally {
      setBusyMemberId(null);
    }
  };

  const activeCount = members.filter((m) => m.isActive).length;

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("team.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeWorkspace.name} — {t("team.signedInAs")}{" "}
            <span className="font-semibold text-foreground">
              {getRoleLabel(locale, activeWorkspace.role)}
            </span>
          </p>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setInviteDialogOpen(true)}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-mint px-4 font-display text-sm font-extrabold text-[#141413] hover:bg-mint/90"
            >
              <Link2 className="size-4" />
              <span>{t("invite.createBtn")}</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 font-display text-sm font-bold text-white hover:bg-cobalt/90"
            >
              <UserPlus className="size-4" />
              <span>{t("team.addMemberBtn")}</span>
            </button>
          </div>
        ) : null}
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-2xl border-[1.5px] border-border bg-coral/15 px-4 py-3 text-sm font-semibold text-coral-strong dark:text-coral"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-24 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      ) : forbidden ? (
        <section className="bento-card p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-border bg-amber-pop text-[#141413]">
              <Lock className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-foreground">
                {t("team.roleScopedAccess")} (
                {getRoleLabel(locale, activeWorkspace.role)})
              </h2>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                {activeWorkspace.role === "CUSTODIAN"
                  ? t("team.custodianScopeDesc")
                  : t("team.contributorScopeDesc")}
              </p>
              {activeWorkspace.scopeNote ? (
                <p className="mt-2 inline-flex rounded-xl border border-border/30 bg-secondary px-3 py-1 text-xs font-semibold text-foreground">
                  {t("team.assignedScope")} {activeWorkspace.scopeNote}
                </p>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <section className="bento-card overflow-hidden">
          <div className="flex items-center justify-between border-b-[1.5px] border-border/15 bg-secondary/50 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-foreground" />
              <h2 className="font-display text-sm font-extrabold text-foreground">
                {t("team.workspaceMembers")}
              </h2>
            </div>
            <span className="tabular-nums rounded-full border border-border bg-mint px-2.5 py-0.5 text-xs font-bold text-[#141413]">
              {activeCount} {t("team.activeSuffix")}
            </span>
          </div>

          <div className="divide-y divide-border/15">
            {members.map((member) => {
              const isBusy = busyMemberId === member.id;
              const canEditThisMember =
                canManage &&
                (canAssignPrimaryOwner || member.role !== "PRIMARY_OWNER");
              const profitEditable =
                member.role === "CO_OWNER" || member.role === "PARTNER";

              return (
                <div
                  key={member.id}
                  className={`flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between ${
                    !member.isActive ? "opacity-60" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-extrabold text-foreground">
                        {member.user.name}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs font-bold ${roleBadgeStyle(
                          member.role
                        )}`}
                      >
                        <Shield className="size-3" />
                        <span>{getRoleLabel(locale, member.role)}</span>
                      </span>


                      {!member.isActive ? (
                        <span className="rounded-full border border-border bg-coral/20 px-2.5 py-0.5 text-xs font-bold text-coral-strong">
                          {t("team.deactivated")}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {member.user.phone ? (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="size-3.5" />
                          <span dir="ltr">{member.user.phone}</span>
                        </span>
                      ) : null}
                      {member.user.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="size-3.5" />
                          <span dir="ltr">{member.user.email}</span>
                        </span>
                      ) : null}
                      {!getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha ? (
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            member.canViewProfit
                              ? "text-mint-strong"
                              : "text-muted-foreground"
                          }`}
                        >
                          {member.canViewProfit ? (
                            <Eye className="size-3.5" />
                          ) : (
                            <EyeOff className="size-3.5" />
                          )}
                          <span>
                            {member.canViewProfit
                              ? t("team.profitVisible")
                              : t("team.profitHidden")}
                          </span>
                        </span>
                      ) : null}
                    </div>

                    {member.scopeNote ? (
                      <p className="text-xs text-muted-foreground">
                        {t("team.scopePrefix")} {member.scopeNote}
                      </p>
                    ) : null}
                  </div>

                  {canEditThisMember ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Change role for ${member.user.name}`}
                        value={member.role}
                        disabled={isBusy}
                        onChange={(e) =>
                          void updateMember(member.id, {
                            role: e.target.value as WorkspaceRole,
                          })
                        }
                        className="min-h-11 rounded-xl border-[1.5px] border-border bg-background px-3 text-xs font-bold text-foreground focus:outline-2 focus:outline-cobalt disabled:opacity-60"
                      >
                        {(canAssignPrimaryOwner
                          ? ALL_ROLES
                          : ALL_ROLES.filter((r) => r !== "PRIMARY_OWNER")
                        ).map((roleOption) => (
                          <option key={roleOption} value={roleOption}>
                            {getRoleLabel(locale, roleOption)}
                          </option>
                        ))}
                      </select>

                      {profitEditable &&
                      !getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void updateMember(member.id, {
                              canViewProfit: !member.canViewProfit,
                            })
                          }
                          className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border bg-secondary px-3 text-xs font-bold text-foreground hover:bg-secondary/80 disabled:opacity-60"
                        >
                          {member.canViewProfit ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                          <span>
                            {member.canViewProfit
                              ? t("team.hideProfit")
                              : t("team.allowProfit")}
                          </span>
                        </button>
                      ) : null}

                      {canAssignPrimaryOwner &&
                      member.user.id !== currentUser?.id ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setResetTarget(member);
                            setTempPassword("");
                            setResetSuccessMsg(null);
                          }}
                          className="bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border bg-secondary px-3 text-xs font-bold text-foreground hover:bg-amber-soft/60 disabled:opacity-60"
                        >
                          <KeyRound className="size-3.5 text-cobalt" />
                          <span>{t("team.resetPassword")}</span>
                        </button>
                      ) : null}

                      {member.user.id !== currentUser?.id ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void updateMember(member.id, {
                              isActive: !member.isActive,
                            })
                          }
                          className={`bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border px-3 text-xs font-bold disabled:opacity-60 ${
                            member.isActive
                              ? "bg-card text-coral-strong hover:bg-coral/15"
                              : "bg-mint text-[#141413]"
                          }`}
                        >
                          {member.isActive ? (
                            <UserMinus className="size-3.5" />
                          ) : (
                            <UserRoundCheck className="size-3.5" />
                          )}
                          <span>
                            {member.isActive
                              ? t("team.deactivate")
                              : t("team.reactivate")}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {canManage ? (
        <InviteLinksPanel
          workspaceId={activeWorkspace.id}
          workspaceName={activeWorkspace.name}
          isHomeMode={getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha}
          canAssignPrimaryOwner={canAssignPrimaryOwner}
          openCreateDialog={inviteDialogOpen}
          onOpenCreateDialogChange={setInviteDialogOpen}
        />
      ) : null}

      <AddMemberDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        workspaceId={activeWorkspace.id}
        workspaceName={activeWorkspace.name}
        isHomeMode={getWorkspaceUiProfile(activeWorkspace).hideGiveKharcha}
        canAssignPrimaryOwner={canAssignPrimaryOwner}
        onAdded={(added) => {
          setMembers((prev) => {
            const exists = prev.some((m) => m.id === added.id);
            return exists
              ? prev.map((m) => (m.id === added.id ? added : m))
              : [...prev, added];
          });
        }}
      />

      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setResetTarget(null);
            setTempPassword("");
            setResetSuccessMsg(null);
          }
        }}
      >
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("team.resetModalTitle")}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {t("team.resetModalDescPrefix")}{" "}
              <strong className="text-foreground">
                {resetTarget?.user.name}
              </strong>
              . {t("team.resetModalDescSuffix")}
            </DialogDescription>
          </DialogHeader>

          {resetSuccessMsg ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-2 rounded-xl border-[1.5px] border-border bg-mint px-3.5 py-3 text-xs font-bold text-[#141413]">
                <Check className="size-4 shrink-0" />
                <span>{resetSuccessMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="bento-pill bento-press min-h-11 w-full cursor-pointer rounded-xl bg-cobalt text-xs font-bold text-white"
              >
                {t("common.done")}
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!resetTarget || tempPassword.length < 6) return;
                setResettingPw(true);
                setErrorMsg(null);
                try {
                  const res = await fetch(
                    `/api/v1/workspaces/${activeWorkspace.id}/members/${resetTarget.id}/reset-password`,
                    {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ newPassword: tempPassword }),
                    }
                  );
                  const payload = (await res.json()) as {
                    data: { revokedSessions: number } | null;
                    error: { message: string } | null;
                  };
                  if (!res.ok) {
                    setErrorMsg(
                      payload.error?.message ?? "Could not reset password"
                    );
                    return;
                  }
                  setResetSuccessMsg(
                    `Password updated for ${resetTarget.user.name} (${payload.data?.revokedSessions ?? 0} session(s) revoked).`
                  );
                } catch {
                  setErrorMsg("Network error resetting password");
                } finally {
                  setResettingPw(false);
                }
              }}
              className="mt-3 space-y-4"
            >
              <div>
                <label
                  htmlFor="reset-member-pw"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("team.newTempPassword")}
                </label>
                <input
                  id="reset-member-pw"
                  type="password"
                  minLength={6}
                  required
                  placeholder={t("auth.minPasswordPlaceholder")}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={resettingPw || tempPassword.length < 6}
                  className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {resettingPw ? t("team.resetting") : t("team.setPassword")}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
