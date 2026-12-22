import * as React from "react";
import { SpacesHub } from "@/components/spaces/spaces-hub";

export const instant = false;

export default function SpacesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
          <div className="h-28 animate-pulse rounded-2xl border-[1.5px] border-border/20 bg-card" />
        </div>
      }
    >
      <SpacesHub />
    </React.Suspense>
  );
}
