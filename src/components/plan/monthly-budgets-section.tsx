"use client";

import * as React from "react";
import { Gauge, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import { getSpaceGroup } from "@/lib/workspace-modules";
import type { CategoryBudgetItemDTO } from "@/lib/budgets";
import { formatPKR, type CategoryItem } from "@/lib/ledger-types";

export function MonthlyBudgetsSection({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { activeWorkspace, dataRevision, bumpDataRevision } = useWorkspace();
  const { t } = useLanguage();

  const [budgets, setBudgets] = React.useState<CategoryBudgetItemDTO[]>([]);
  const [categories, setCategories] = React.useState<CategoryItem[]>([]);
  const [canManage, setCanManage] = React.useState(false);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [categoryId, setCategoryId] = React.useState("");
  const [monthlyLimit, setMonthlyLimit] = React.useState("");
  const [alertPct, setAlertPct] = React.useState("80");
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const workspaceId = activeWorkspace?.id ?? null;
  const fetchKey = workspaceId ? `${workspaceId}:${dataRevision}` : null;

  React.useEffect(() => {
    if (!workspaceId || !fetchKey) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/v1/workspaces/${workspaceId}/budgets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [], meta: {} })),
      fetch(`/api/v1/workspaces/${workspaceId}/categories`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([bRes, cRes]) => {
        if (cancelled) return;
        setBudgets((bRes.data ?? []) as CategoryBudgetItemDTO[]);
        setCanManage(Boolean(bRes.meta?.canManageBudgets));
        const expenseCats = ((cRes.data ?? []) as CategoryItem[]).filter(
          (c) => c.kind === "EXPENSE" || c.kind === "KHARCHA"
        );
        setCategories(expenseCats);
        setCategoryId((prev) => prev || expenseCats[0]?.id || "");
        setLoadedKey(fetchKey);
      })
      .catch(() => {
        if (!cancelled) setLoadedKey(fetchKey);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, fetchKey]);

  const loading = Boolean(fetchKey) && loadedKey !== fetchKey && budgets.length === 0;

  if (!activeWorkspace) return null;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!categoryId || (Number(monthlyLimit) || 0) <= 0) {
      setErrorMsg("Select a category and enter a monthly cap greater than 0");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.id}/budgets`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categoryId,
            monthlyLimit: Number(monthlyLimit),
            alertThresholdPct: Math.min(100, Math.max(10, Number(alertPct) || 80)),
          }),
        }
      );
      const payload = (await res.json()) as {
        data: CategoryBudgetItemDTO[] | null;
        error: { message: string } | null;
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message ?? "Could not save budget");
        return;
      }
      if (payload.data) setBudgets(payload.data);
      setMonthlyLimit("");
      setDialogOpen(false);
      bumpDataRevision();
    } catch {
      setErrorMsg("Network error saving budget");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (budgetId: string) => {
    const res = await fetch(
      `/api/v1/workspaces/${activeWorkspace.id}/budgets?budgetId=${encodeURIComponent(budgetId)}`,
      { method: "DELETE", credentials: "include" }
    );
    if (res.ok) {
      setBudgets((prev) => prev.filter((b) => b.id !== budgetId));
      bumpDataRevision();
    }
  };

  const visibleBudgets = compact ? budgets.slice(0, 4) : budgets;

  return (
    <section
      aria-label={t("budget.title")}
      className="bento-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint text-[#141413]">
            <Gauge className="size-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-extrabold text-foreground">
              {t("budget.title")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("budget.subtitle")}
            </p>
          </div>
        </div>

        {canManage ? (
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setDialogOpen(true);
            }}
            className="bento-pill bento-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl bg-cobalt px-3 text-xs font-bold text-white"
          >
            <Plus className="size-3.5" />
            <span>{t("budget.setBudgetBtn")}</span>
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="h-20 animate-pulse rounded-xl bg-secondary" />
      ) : visibleBudgets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/40 bg-secondary/35 p-4 text-xs font-medium text-muted-foreground">
          {getSpaceGroup(activeWorkspace.type) === "BUSINESS"
            ? t("budget.emptyBusiness")
            : t("budget.empty")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visibleBudgets.map((b) => {
            const remNum = Number(b.remaining);
            const barClass =
              b.status === "EXCEEDED"
                ? "bg-coral"
                : b.status === "WARNING"
                  ? "bg-amber-pop"
                  : "bg-mint";
            const badgeClass =
              b.status === "EXCEEDED"
                ? "bg-coral text-white"
                : b.status === "WARNING"
                  ? "bg-amber-pop text-[#141413]"
                  : "bg-mint text-[#141413]";
            const statusLabel =
              b.status === "EXCEEDED"
                ? t("budget.statusExceeded")
                : b.status === "WARNING"
                  ? t("budget.statusWarning")
                  : t("budget.statusOk");

            return (
              <div
                key={b.id}
                className="rounded-2xl border-[1.5px] border-border/30 bg-background p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-sm font-extrabold text-foreground">
                    {b.categoryName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full border border-border px-2 py-0.5 text-[10px] font-extrabold ${badgeClass}`}
                    >
                      {statusLabel} · {b.pctUsed}%
                    </span>
                    {canManage && !compact ? (
                      <button
                        type="button"
                        aria-label={`Remove ${b.categoryName} budget`}
                        onClick={() => void handleDelete(b.id)}
                        className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-coral/15 hover:text-coral-strong"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full border border-border bg-secondary">
                  <div
                    className={`h-full transition-[width] duration-200 ${barClass}`}
                    style={{ width: `${Math.min(100, Math.max(3, b.pctUsed))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
                  <span className="text-muted-foreground">
                    {t("budget.spentPrefix")}{" "}
                    <strong dir="ltr" className="tabular-nums text-foreground">
                      {formatPKR(b.actualSpent)}
                    </strong>{" "}
                    {t("budget.ofPrefix")}{" "}
                    <span dir="ltr" className="tabular-nums">
                      {formatPKR(b.monthlyLimit)}
                    </span>
                  </span>
                  <span
                    className={
                      remNum < 0 ? "text-coral-strong" : "text-mint-strong"
                    }
                  >
                    <span dir="ltr" className="tabular-nums font-bold">
                      {formatPKR(Math.abs(remNum))}
                    </span>{" "}
                    {remNum < 0 ? t("budget.overSuffix") : t("budget.leftSuffix")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bento-card max-w-md border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("budget.setBudgetBtn")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("budget.subtitle")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="mt-3 space-y-4">
            <div>
              <label
                htmlFor="budget-category"
                className="mb-1 block text-xs font-bold text-foreground"
              >
                {t("budget.categoryLabel")}
              </label>
              <select
                id="budget-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="budget-limit"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("budget.monthlyCapLabel")}
                </label>
                <input
                  id="budget-limit"
                  type="number"
                  step="any"
                  min="1"
                  placeholder="40000"
                  value={monthlyLimit}
                  onChange={(e) => setMonthlyLimit(e.target.value)}
                  required
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-bold text-foreground"
                />
              </div>

              <div>
                <label
                  htmlFor="budget-pct"
                  className="mb-1 block text-xs font-bold text-foreground"
                >
                  {t("budget.alertPctLabel")}
                </label>
                <input
                  id="budget-pct"
                  type="number"
                  min="10"
                  max="100"
                  value={alertPct}
                  onChange={(e) => setAlertPct(e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm font-bold text-foreground"
                />
              </div>
            </div>

            {errorMsg ? (
              <p role="alert" className="text-xs font-bold text-coral-strong">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-5 text-xs font-extrabold text-white disabled:opacity-60"
              >
                {saving ? t("common.saving") : t("budget.saveBtn")}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
