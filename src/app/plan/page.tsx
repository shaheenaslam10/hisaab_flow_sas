import * as React from "react";
import { PlanHub } from "@/components/plan/plan-hub";

export const instant = false;

export default function PlanPage() {
  return (
    <React.Suspense
      fallback={
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-44 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      }
    >
      <PlanHub />
    </React.Suspense>
  );
}
