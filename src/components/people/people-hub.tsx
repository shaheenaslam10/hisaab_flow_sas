"use client";

import * as React from "react";
import { Briefcase, Shield, WalletCards } from "lucide-react";
import { TeamDirectory } from "@/components/people/team-directory";
import { PartiesDirectory } from "@/components/people/parties-directory";
import { AgreementsHub } from "@/components/people/agreements-hub";
import { useLanguage } from "@/components/shell/language-context";
import { useWorkspace } from "@/components/shell/workspace-context";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";

type PeopleTab = "parties" | "agreements" | "team";

export function PeopleHub() {
  const { activeWorkspace } = useWorkspace();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = React.useState<PeopleTab>("parties");

  const profile = activeWorkspace
    ? getWorkspaceUiProfile(activeWorkspace)
    : null;
  const showAgreements = profile ? profile.modules.agreements : true;
  const effectiveTab: PeopleTab =
    activeTab === "agreements" && !showAgreements ? "parties" : activeTab;

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="People views"
        className="flex flex-wrap gap-1.5 rounded-2xl border-[1.5px] border-border bg-card p-1.5 shadow-[2px_2px_0px_var(--hf-shadow)] sm:inline-flex"
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === "parties"}
          onClick={() => setActiveTab("parties")}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 font-display text-sm font-bold transition-colors ${
            effectiveTab === "parties"
              ? "border-[1.5px] border-border bg-mint text-[#141413]"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <WalletCards className="size-4" />
          <span>{t("people.tabParties")}</span>
        </button>

        {showAgreements ? (
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === "agreements"}
            onClick={() => setActiveTab("agreements")}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 font-display text-sm font-bold transition-colors ${
              effectiveTab === "agreements"
                ? "border-[1.5px] border-border bg-mint text-[#141413]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Briefcase className="size-4" />
            <span>{t("people.tabAgreements")}</span>
          </button>
        ) : null}

        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === "team"}
          onClick={() => setActiveTab("team")}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 font-display text-sm font-bold transition-colors ${
            effectiveTab === "team"
              ? "border-[1.5px] border-border bg-mint text-[#141413]"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Shield className="size-4" />
          <span>{t("people.tabTeam")}</span>
        </button>
      </div>

      {effectiveTab === "parties" ? (
        <PartiesDirectory />
      ) : effectiveTab === "agreements" ? (
        <AgreementsHub />
      ) : (
        <TeamDirectory />
      )}
    </div>
  );
}
