import * as React from "react";
import { UnitsHub } from "@/components/units/units-hub";

export const instant = false;

export default function UnitsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-64 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-64 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      }
    >
      <UnitsHub />
    </React.Suspense>
  );
}
