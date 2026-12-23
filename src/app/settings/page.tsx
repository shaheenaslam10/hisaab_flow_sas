import * as React from "react";
import { SettingsHub } from "@/components/settings/settings-hub";

export const instant = false;

export default function SettingsPage() {
  return (
    <React.Suspense
      fallback={<div className="h-48 animate-pulse rounded-2xl bg-secondary" />}
    >
      <SettingsHub />
    </React.Suspense>
  );
}
