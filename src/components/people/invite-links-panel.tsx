"use client";

import * as React from "react";
import {
  Check,
  Copy,
  Link2,
  MessageCircle,
  Trash2,
  Wallet,
} from "lucide-react";
import type { WorkspaceRole } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/shell/language-context";
import { getRoleLabel } from "@/lib/i18n";
import type { WorkspaceInviteDTO } from "@/lib/invites";
import {
  buildWhatsAppUrl,
  formatWorkspaceInviteWhatsApp,
} from "@/lib/whatsapp-share";

const ALL_ROLES: WorkspaceRole[] = [
  "PRIMARY_OWNER",
  "CO_OWNER",
  "PARTNER",
  "MANAGER",
  "SALESMAN",
  "CUSTODIAN",
  "CONTRIBUTOR",
];

const HOME_ROLES: WorkspaceRole[] = [
  "PRIMARY_OWNER",
  "CO_OWNER",
  "MANAGER",
  "CUSTODIAN",
];

export function InviteLinksPanel({
  workspaceId,
  workspaceName,
  isHomeMode,
  canAssignPrimaryOwner,
  openCreateDialog,
  onOpenCreateDialogChange,
}: {
  workspaceId: string;
  workspaceName: string;
  isHomeMode: boolean;
  canAssignPrimaryOwner: boolean;
  openCreateDialog: boolean;
  onOpenCreateDialogChange: (open: boolean) => void;
}) {
  const { locale, t } = useLanguage();
  const [invites, setInvites] = React.useState<WorkspaceInviteDTO[]>([]);
  const [role, setRole] = React.useState<WorkspaceRole>(
    isHomeMode ? "CO_OWNER" : "SALESMAN"
  );
  const [inviteeLabel, setInviteeLabel] = React.useState("");
  const [canViewProfit, setCanViewProfit] = React.useState(false);
  const [autoWallet, setAutoWallet] = React.useState(true);
  const [walletName, setWalletName] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [latestCreatedUrl, setLatestCreatedUrl] = React.useState<string | null>(
    null
  );

  const loadInvites = React.useCallback(() => {
    fetch(`/api/v1/workspaces/${workspaceId}/invites`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((payload: { data?: WorkspaceInviteDTO[] }) => {
        setInvites(payload.data ?? []);
      })
      .catch(() => {});
  }, [workspaceId]);

  React.useEffect(() => {
    loadInvites();
  }, [loadInvites]);

  const baseRoles = isHomeMode ? HOME_ROLES : ALL_ROLES;
  const assignableRoles = canAssignPrimaryOwner
    ? baseRoles
    : baseRoles.filter((r) => r !== "PRIMARY_OWNER");

  const getFullUrl = (token: string) =>
    typeof window !== "undefined"
      ? `${window.location.origin}/join/${token}`
      : `/join/${token}`;

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    setLatestCreatedUrl(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/invites`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          inviteeLabel: inviteeLabel.trim() || null,
          canViewProfit:
            !isHomeMode && (role === "CO_OWNER" || role === "PARTNER")
              ? canViewProfit
              : false,
          autoCreateCustodianWallet: role === "CUSTODIAN" && autoWallet,
          walletName:
            role === "CUSTODIAN" && autoWallet ? walletName.trim() || null : null,
        }),
      });
      const payload = (await res.json()) as {
        data: (WorkspaceInviteDTO & { inviteUrl?: string }) | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not create invite link");
        return;
      }
      setLatestCreatedUrl(
        payload.data.inviteUrl ?? getFullUrl(payload.data.token)
      );
      setInviteeLabel("");
      setWalletName("");
      loadInvites();
    } catch {
      setErrorMsg("Network error creating invite link");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    const res = await fetch(
      `/api/v1/workspaces/${workspaceId}/invites/${inviteId}`,
      { method: "DELETE", credentials: "include" }
    );
    if (res.ok) {
      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    }
  };

  const handleCopy = (id: string, url: string) => {
    void navigator.clipboard.writeText(url).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    });
  };

  return (
    <>
      {invites.length > 0 ? (
        <section className="bento-card overflow-hidden">
          <div className="flex items-center justify-between border-b-[1.5px] border-border/15 bg-secondary/50 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Link2 className="size-4 text-cobalt" />
              <h2 className="font-display text-sm font-extrabold text-foreground">
                {t("invite.pendingTitle")} ({invites.length})
              </h2>
            </div>
          </div>

          <div className="divide-y divide-border/15">
            {invites.map((inv) => {
              const url = getFullUrl(inv.token);
              const waText = formatWorkspaceInviteWhatsApp({
                workspaceName,
                roleLabel: getRoleLabel(locale, inv.role),
                inviteUrl: url,
                locale,
              });
              const waHref = buildWhatsAppUrl(null, waText);

              return (
                <div
                  key={inv.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-foreground">
                        {inv.inviteeLabel || getRoleLabel(locale, inv.role)}
                      </span>
                      <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                        {getRoleLabel(locale, inv.role)}
                      </span>
                      {inv.autoCreateCustodianWallet ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-[#141413]">
                          <Wallet className="size-3" />
                          <span>{inv.walletName || "Auto Wallet"}</span>
                        </span>
                      ) : null}
                      {inv.acceptedAt ? (
                        <span className="rounded-full border border-border bg-mint px-2 py-0.5 text-[10px] font-extrabold text-[#141413]">
                          {t("invite.accepted")}
                          {inv.acceptedByName ? ` · ${inv.acceptedByName}` : ""}
                        </span>
                      ) : inv.isExpired ? (
                        <span className="rounded-full border border-border bg-coral/20 px-2 py-0.5 text-[10px] font-bold text-coral-strong">
                          {t("invite.expired")}
                        </span>
                      ) : null}
                    </div>
                    <p
                      dir="ltr"
                      className="mt-1 truncate font-mono text-[11px] text-muted-foreground"
                    >
                      {url}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!inv.acceptedAt && !inv.isExpired ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopy(inv.id, url)}
                          className="bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-secondary"
                        >
                          {copiedId === inv.id ? (
                            <Check className="size-3.5 text-mint-strong" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                          <span>
                            {copiedId === inv.id
                              ? t("invite.copied")
                              : t("invite.copyLink")}
                          </span>
                        </button>
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="bento-pill bento-press inline-flex min-h-10 items-center gap-1 rounded-xl bg-mint px-3 text-xs font-extrabold text-[#141413]"
                        >
                          <MessageCircle className="size-3.5" />
                          <span>{t("invite.shareWhatsApp")}</span>
                        </a>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleRevoke(inv.id)}
                      className="bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-border/40 bg-card px-2.5 text-xs font-bold text-coral-strong hover:bg-coral/15"
                    >
                      <Trash2 className="size-3.5" />
                      <span>{t("invite.revoke")}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <Dialog
        open={openCreateDialog}
        onOpenChange={(v) => {
          onOpenCreateDialogChange(v);
          if (!v) {
            setErrorMsg(null);
            setLatestCreatedUrl(null);
          }
        }}
      >
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("invite.dialogTitle")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("invite.dialogDesc")}
            </DialogDescription>
          </DialogHeader>

          {latestCreatedUrl ? (
            <div className="mt-3 space-y-3">
              <div className="rounded-xl border-[1.5px] border-border bg-mint/30 p-3">
                <p
                  dir="ltr"
                  className="break-all font-mono text-xs font-bold text-foreground"
                >
                  {latestCreatedUrl}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy("latest", latestCreatedUrl)}
                  className="bento-pill bento-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-extrabold text-white"
                >
                  {copiedId === "latest" ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  <span>
                    {copiedId === "latest"
                      ? t("invite.copied")
                      : t("invite.copyLink")}
                  </span>
                </button>
                <a
                  href={buildWhatsAppUrl(
                    null,
                    formatWorkspaceInviteWhatsApp({
                      workspaceName,
                      roleLabel: getRoleLabel(locale, role),
                      inviteUrl: latestCreatedUrl,
                      locale,
                    })
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="bento-pill bento-press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-xs font-extrabold text-[#141413]"
                >
                  <MessageCircle className="size-4" />
                  <span>{t("invite.shareWhatsApp")}</span>
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="mt-3 space-y-4">
              <div>
                <label
                  htmlFor="inv-link-role"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("team.workspaceRole")}
                </label>
                <select
                  id="inv-link-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as WorkspaceRole)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {getRoleLabel(locale, r)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inv-link-label"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("invite.labelOpt")}
                </label>
                <input
                  id="inv-link-label"
                  type="text"
                  placeholder={t("invite.labelPlaceholder")}
                  value={inviteeLabel}
                  onChange={(e) => setInviteeLabel(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground"
                />
              </div>

              {!isHomeMode && (role === "CO_OWNER" || role === "PARTNER") ? (
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border-[1.5px] border-border bg-secondary/50 px-3 py-2.5">
                  <span className="text-xs font-bold text-foreground">
                    {t("team.allowProfitTitle")}
                  </span>
                  <input
                    type="checkbox"
                    checked={canViewProfit}
                    onChange={(e) => setCanViewProfit(e.target.checked)}
                    className="size-4 accent-cobalt"
                  />
                </label>
              ) : null}

              {role === "CUSTODIAN" ? (
                <div className="space-y-2 rounded-xl border-[1.5px] border-border bg-amber-soft/35 p-3">
                  <label className="flex cursor-pointer items-start justify-between gap-2">
                    <div>
                      <span className="block text-xs font-extrabold text-foreground">
                        {t("invite.autoWalletLabel")}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {t("invite.autoWalletDesc")}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoWallet}
                      onChange={(e) => setAutoWallet(e.target.checked)}
                      className="mt-0.5 size-4 accent-cobalt"
                    />
                  </label>
                  {autoWallet ? (
                    <input
                      type="text"
                      placeholder={t("invite.walletNamePlaceholder")}
                      value={walletName}
                      onChange={(e) => setWalletName(e.target.value)}
                      className="min-h-10 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-xs text-foreground"
                    />
                  ) : null}
                </div>
              ) : null}

              {errorMsg ? (
                <p role="alert" className="text-xs font-bold text-coral-strong">
                  {errorMsg}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={creating}
                className="bento-pill bento-press min-h-11 w-full cursor-pointer rounded-xl bg-cobalt text-sm font-extrabold text-white disabled:opacity-60"
              >
                {creating ? t("invite.generating") : t("invite.generateBtn")}
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
