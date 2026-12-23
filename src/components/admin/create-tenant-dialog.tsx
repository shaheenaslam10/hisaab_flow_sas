"use client";

import * as React from "react";
import { Check, CheckCircle2, Copy, Crown, UserPlus } from "lucide-react";
import type { TenantPlan } from "@/generated/prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { IndustryTemplateItem } from "@/lib/super-admin";
import { defaultSpaceNameForTemplate } from "@/lib/billing-helpers";

interface CreatedAccountSummary {
  ownerName: string;
  contact: string;
  password: string;
  tenantName: string;
  isCompFree: boolean;
  planLabel: string;
  spaces: Array<{ name: string; type: string }>;
}

interface SelectedSpaceDraft {
  templateCode: string;
  name: string;
}

export function CreateTenantDialog({
  open,
  onOpenChange,
  templates,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: IndustryTemplateItem[];
  onCreated: () => void;
}) {
  const activeTemplates = React.useMemo(
    () => templates.filter((t) => t.isActive),
    [templates]
  );

  const [ownerName, setOwnerName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [tenantName, setTenantName] = React.useState("");
  const [plan, setPlan] = React.useState<TenantPlan>("PRO");
  const [isCompFree, setIsCompFree] = React.useState(true);
  const [compPlan, setCompPlan] = React.useState<"PRO" | "ENTERPRISE">("PRO");
  const [compNote, setCompNote] = React.useState("Family / VIP Gift");
  const [compExpiresDate, setCompExpiresDate] = React.useState("");
  const [selectedSpaces, setSelectedSpaces] = React.useState<
    SelectedSpaceDraft[]
  >([
    {
      templateCode: "FURNITURE_SHOP",
      name: defaultSpaceNameForTemplate("FURNITURE_SHOP"),
    },
  ]);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [createdSummary, setCreatedSummary] =
    React.useState<CreatedAccountSummary | null>(null);
  const [copiedSummary, setCopiedSummary] = React.useState(false);

  const resetForm = () => {
    setOwnerName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setTenantName("");
    setPlan("PRO");
    setIsCompFree(true);
    setCompPlan("PRO");
    setCompNote("Family / VIP Gift");
    setCompExpiresDate("");
    setSelectedSpaces([
      {
        templateCode: "FURNITURE_SHOP",
        name: defaultSpaceNameForTemplate("FURNITURE_SHOP"),
      },
    ]);
    setErrorMsg(null);
    setCreatedSummary(null);
    setCopiedSummary(false);
  };

  const toggleSpace = (code: string) => {
    setSelectedSpaces((prev) => {
      const exists = prev.some((s) => s.templateCode === code);
      if (exists) {
        if (prev.length <= 1) return prev;
        return prev.filter((s) => s.templateCode !== code);
      }
      return [
        ...prev,
        {
          templateCode: code,
          name: defaultSpaceNameForTemplate(code),
        },
      ];
    });
  };

  const updateSpaceName = (code: string, name: string) => {
    setSelectedSpaces((prev) =>
      prev.map((s) => (s.templateCode === code ? { ...s, name } : s))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 8) {
      setErrorMsg("Temporary password must be at least 8 characters");
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setErrorMsg("Provide an email address or phone number");
      return;
    }

    setSubmitting(true);
    try {
      const compExpiresAt = compExpiresDate
        ? new Date(`${compExpiresDate}T23:59:59.000Z`).toISOString()
        : null;

      const res = await fetch("/api/v1/admin/tenants", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          tenantName: tenantName.trim() || undefined,
          plan: isCompFree ? compPlan : plan,
          isCompFree,
          compPlan: isCompFree ? compPlan : undefined,
          compNote: isCompFree ? compNote.trim() || null : null,
          compExpiresAt: isCompFree ? compExpiresAt : null,
          spaces: selectedSpaces.map((s) => ({
            templateCode: s.templateCode,
            name: s.name.trim() || defaultSpaceNameForTemplate(s.templateCode),
          })),
        }),
      });

      const payload = (await res.json()) as {
        data?: {
          tenantId: string;
          tenantName: string;
          plan: TenantPlan;
          isCompFree: boolean;
          compPlan: TenantPlan | null;
          workspaces: Array<{ name: string; type: string }>;
        };
        error?: { message: string } | null;
      };

      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not create account");
        return;
      }

      setCreatedSummary({
        ownerName: ownerName.trim(),
        contact: email.trim() || phone.trim(),
        password,
        tenantName: payload.data.tenantName,
        isCompFree: payload.data.isCompFree,
        planLabel: payload.data.isCompFree
          ? `VIP Free (${payload.data.compPlan ?? compPlan})`
          : payload.data.plan,
        spaces: payload.data.workspaces,
      });
      onCreated();
    } catch {
      setErrorMsg("Network error creating tenant account");
    } finally {
      setSubmitting(false);
    }
  };

  const buildShareText = (summary: CreatedAccountSummary) => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const spaceList = summary.spaces.map((s) => `• ${s.name}`).join("\n");
    return [
      `Assalam-o-Alaikum ${summary.ownerName},`,
      `Your HisaabFlow account "${summary.tenantName}" is ready!`,
      `Login URL: ${origin}/login`,
      `Login ID: ${summary.contact}`,
      `Temporary Password: ${summary.password}`,
      `Plan: ${summary.planLabel}`,
      `Workspaces:\n${spaceList}`,
      `Please change your password in Settings after signing in.`,
    ].join("\n");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm();
        onOpenChange(next);
      }}
    >
      <DialogContent className="bento-card max-h-[92vh] max-w-xl overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-extrabold text-foreground">
            <UserPlus className="size-5 text-cobalt" />
            <span>Create Customer / VIP Account</span>
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Directly provision an account with starter workspaces and optional
            lifetime VIP Free access (Rs. 0).
          </DialogDescription>
        </DialogHeader>

        {createdSummary ? (
          <div className="mt-3 space-y-4">
            <div className="rounded-2xl border-[1.5px] border-border bg-mint/30 p-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <CheckCircle2 className="size-5 text-[#141413]" />
                <span>Account created for {createdSummary.ownerName}</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Share the credentials below securely with the owner so they can
                sign in right away.
              </p>

              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl border border-border/30 bg-card p-3 font-mono text-xs text-foreground">
                {buildShareText(createdSummary)}
              </pre>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(buildShareText(createdSummary))
                      .then(() => {
                        setCopiedSummary(true);
                        window.setTimeout(() => setCopiedSummary(false), 2000);
                      });
                  }}
                  className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-extrabold text-white"
                >
                  <Copy className="size-3.5" />
                  <span>
                    {copiedSummary ? "Copied Credentials!" : "Copy Login Details"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    onOpenChange(false);
                  }}
                  className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-card px-4 text-xs font-bold text-foreground"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-2 space-y-4">
            {errorMsg ? (
              <div
                role="alert"
                className="rounded-xl border-[1.5px] border-border bg-coral/15 px-3.5 py-2.5 text-xs font-bold text-coral-strong"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-tenant-owner"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Owner Full Name
                </label>
                <input
                  id="new-tenant-owner"
                  type="text"
                  required
                  minLength={2}
                  placeholder="e.g. Haji Aslam"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                />
              </div>

              <div>
                <label
                  htmlFor="new-tenant-group"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Account / Group Name (optional)
                </label>
                <input
                  id="new-tenant-group"
                  type="text"
                  placeholder="e.g. Aslam Family & Shop"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-tenant-email"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Email
                </label>
                <input
                  id="new-tenant-email"
                  type="email"
                  placeholder="owner@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                />
              </div>

              <div>
                <label
                  htmlFor="new-tenant-phone"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  Phone (WhatsApp)
                </label>
                <input
                  id="new-tenant-phone"
                  type="tel"
                  placeholder="03001234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="new-tenant-password"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                Temporary Password (min 8 chars)
              </label>
              <input
                id="new-tenant-password"
                type="text"
                required
                minLength={8}
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-mono text-foreground"
              />
            </div>

            {/* VIP / Comp Free Box */}
            <div className="space-y-3 rounded-2xl border-[1.5px] border-border bg-amber-soft/50 p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-display text-xs font-extrabold text-foreground">
                  <Crown className="size-4 text-amber-pop" />
                  <span>Grant Free VIP / Comp Access (Rs. 0)</span>
                </span>
                <input
                  type="checkbox"
                  checked={isCompFree}
                  onChange={(e) => setIsCompFree(e.target.checked)}
                  className="size-5 accent-cobalt"
                />
              </label>

              {isCompFree ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="vip-tier"
                      className="mb-1 block text-[11px] font-bold text-foreground"
                    >
                      VIP Tier
                    </label>
                    <select
                      id="vip-tier"
                      value={compPlan}
                      onChange={(e) =>
                        setCompPlan(e.target.value as "PRO" | "ENTERPRISE")
                      }
                      className="min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                    >
                      <option value="PRO">PRO</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="vip-note"
                      className="mb-1 block text-[11px] font-bold text-foreground"
                    >
                      Reason / Note
                    </label>
                    <input
                      id="vip-note"
                      type="text"
                      placeholder="Family / Founding Beta"
                      value={compNote}
                      onChange={(e) => setCompNote(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vip-expiry"
                      className="mb-1 block text-[11px] font-bold text-foreground"
                    >
                      Expiry (blank = Lifetime)
                    </label>
                    <input
                      id="vip-expiry"
                      type="date"
                      value={compExpiresDate}
                      onChange={(e) => setCompExpiresDate(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-border bg-card px-2 text-xs text-foreground"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="regular-plan"
                    className="mb-1 block text-[11px] font-bold text-foreground"
                  >
                    Initial Plan Tier
                  </label>
                  <select
                    id="regular-plan"
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as TenantPlan)}
                    className="min-h-10 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground"
                  >
                    <option value="FREE">FREE</option>
                    <option value="PRO">PRO</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>
              )}
            </div>

            {/* Starter Spaces Multi-Select */}
            <div className="space-y-2 rounded-2xl border-[1.5px] border-border bg-secondary/40 p-3.5">
              <p className="text-xs font-extrabold text-foreground">
                Starter Workspaces ({selectedSpaces.length} selected)
              </p>
              <div className="space-y-2">
                {activeTemplates.map((tpl) => {
                  const chosen = selectedSpaces.find(
                    (s) => s.templateCode === tpl.code
                  );
                  return (
                    <div
                      key={tpl.code}
                      className={`rounded-xl border-[1.5px] p-2.5 transition-colors ${
                        chosen
                          ? "border-border bg-card shadow-[2px_2px_0px_var(--hf-shadow)]"
                          : "border-border/25 bg-card/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSpace(tpl.code)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 text-start"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex size-5 shrink-0 items-center justify-center rounded-md border border-border ${
                              chosen
                                ? "bg-mint text-[#141413]"
                                : "bg-background"
                            }`}
                          >
                            {chosen ? <Check className="size-3.5" /> : null}
                          </span>
                          <span className="font-display text-xs font-extrabold text-foreground">
                            {tpl.name}
                          </span>
                        </div>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {tpl.defaultWorkspaceType}
                        </span>
                      </button>

                      {chosen ? (
                        <input
                          type="text"
                          value={chosen.name}
                          onChange={(e) =>
                            updateSpaceName(tpl.code, e.target.value)
                          }
                          placeholder={`Space name for ${tpl.name}`}
                          className="mt-2 min-h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground"
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-5 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {submitting ? "Creating..." : "Create Account"}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
