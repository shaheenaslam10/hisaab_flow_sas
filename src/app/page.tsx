import * as React from "react";
import { BentoDashboard } from "@/components/dashboard/bento-dashboard";
import { LandingPage } from "@/components/marketing/landing-page";
import { hasValidServerSession } from "@/lib/server-session";

export const instant = false;

async function RootSessionGate() {
  const authenticated = await hasValidServerSession();
  return authenticated ? <BentoDashboard /> : <LandingPage />;
}

export default function HomePage() {
  return (
    <React.Suspense
      fallback={<div className="min-h-screen w-full bg-background" />}
    >
      <RootSessionGate />
    </React.Suspense>
  );
}
