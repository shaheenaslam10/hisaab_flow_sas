"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock3,
  HandCoins,
  Plus,
  Wallet,
  XCircle,
} from "lucide-react";
import { WorkLogDialog } from "@/components/people/work-log-dialog";
import { useLanguage } from "@/components/shell/language-context";
import { getRoleLabel, getWorkLogStatusLabel } from "@/lib/i18n";
import { formatPKR, formatShortDate } from "@/lib/ledger-types";
import type { ContributorSummaryData } from "@/lib/agreement-types";

export function ContributorPortal({
  workspaceId,
  workspaceName,
  data,
  onSubmitted,
}: {
  workspaceId: string;
  workspaceName: string;
  data: ContributorSummaryData;
  onSubmitted: () => void;
}) {
  const { locale, t } = useLanguage();
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const units = data.availableUnits ?? [];

  const netNum = Number(data.netPendingBalance);
  const netDescription =
    netNum < 0
      ? t("contrib.pendingToReceive")
      : netNum > 0
        ? t("contrib.owedToShop")
        : t("contrib.allSettled");

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("contrib.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.partyName ?? getRoleLabel(locale, "CONTRIBUTOR")}{" "}
            {t("contrib.at")} {workspaceName}
          </p>
        </div>

        <button
          type="button"
          disabled={data.agreements.length === 0}
          onClick={() => setSubmitOpen(true)}
          className="bento-pill bento-press inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-cobalt px-5 font-display text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-50"
        >
          <Plus className="size-5" />
          <span>{t("contrib.submitWork")}</span>
        </button>
      </section>

      {/* 3 Crisp KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="bento-card bg-mint p-5 text-[#141413]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#141413]/80">
            <CheckCircle2 className="size-4" />
            <span>{t("contrib.approvedWork")}</span>
          </div>
          <p
            dir="ltr"
            className="tabular-nums mt-2 text-start font-display text-2xl font-extrabold sm:text-3xl"
          >
            {formatPKR(data.approvedEarnings)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#141413]/75">
            {t("contrib.readySettlement")}
          </p>
        </div>

        <div className="bento-card bg-amber-soft/70 p-5 text-[#141413] dark:bg-amber-soft/40 dark:text-foreground">
          <div className="flex items-center gap-2 text-xs font-bold opacity-80">
            <HandCoins className="size-4" />
            <span>{t("contrib.kharchaTaken")}</span>
          </div>
          <p
            dir="ltr"
            className="tabular-nums mt-2 text-start font-display text-2xl font-extrabold sm:text-3xl"
          >
            {formatPKR(data.kharchaTaken)}
          </p>
          <p className="mt-1 text-xs opacity-75">{t("contrib.totalAdvances")}</p>
        </div>

        <div className="bento-card p-5">
          <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <Wallet className="size-4" />
            <span>{t("contrib.netBalance")}</span>
          </div>
          <p
            dir="ltr"
            className={`tabular-nums mt-2 text-start font-display text-2xl font-extrabold sm:text-3xl ${
              netNum < 0
                ? "text-mint-strong"
                : netNum > 0
                  ? "text-coral-strong dark:text-coral"
                  : "text-foreground"
            }`}
          >
            {formatPKR(Math.abs(netNum))}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{netDescription}</p>
        </div>
      </div>

      {/* Live Submitted Log History */}
      <section className="bento-card overflow-hidden">
        <div className="flex items-center justify-between border-b-[1.5px] border-border/15 bg-secondary/50 px-5 py-3.5">
          <h2 className="font-display text-sm font-extrabold text-foreground">
            {t("contrib.myLogs")}
          </h2>
          <span className="tabular-nums rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-bold text-foreground">
            {data.recentLogs.length} {t("contrib.entries")}
          </span>
        </div>

        {data.recentLogs.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-display text-base font-bold text-foreground">
              {t("contrib.noLogsTitle")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("contrib.noLogsDesc")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/15">
            {data.recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {log.photoUrls[0] ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={log.photoUrls[0]}
                      alt={log.title}
                      className="size-12 shrink-0 rounded-xl border border-border object-cover"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-extrabold text-foreground">
                        {log.title}
                      </p>
                      {log.unitCode ? (
                        <span className="rounded-md border border-border/40 bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground">
                          {log.unitCode}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatShortDate(log.occurredAt)}
                      {log.rejectionReason
                        ? ` — ${t("contrib.reasonPrefix")} ${log.rejectionReason}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span
                    dir="ltr"
                    className="tabular-nums font-display text-base font-extrabold text-foreground"
                  >
                    {formatPKR(log.payableAmount)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[11px] font-bold ${
                      log.status === "APPROVED" || log.status === "SETTLED"
                        ? "bg-mint text-[#141413]"
                        : log.status === "REJECTED"
                          ? "bg-coral text-white"
                          : "bg-amber-pop text-[#141413]"
                    }`}
                  >
                    {log.status === "PENDING" ? (
                      <Clock3 className="size-3" />
                    ) : log.status === "REJECTED" ? (
                      <XCircle className="size-3" />
                    ) : (
                      <CheckCircle2 className="size-3" />
                    )}
                    <span>{getWorkLogStatusLabel(locale, log.status)}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {submitOpen ? (
        <WorkLogDialog
          key={`contrib-${workspaceId}-${data.recentLogs.length}`}
          open={submitOpen}
          onOpenChange={setSubmitOpen}
          workspaceId={workspaceId}
          agreements={data.agreements}
          units={units}
          isContributor
          onCreated={onSubmitted}
        />
      ) : null}
    </div>
  );
}
