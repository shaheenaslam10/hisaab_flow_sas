"use client";

import { usePathname } from "next/navigation";
import { WorkspaceProvider } from "./workspace-context";
import { LanguageProvider } from "./language-context";
import { AppShell } from "./app-shell";

export function SiteShell({children}: {children: React.ReactNode}) {
  const path = usePathname();
  if (path === "/admin" || path.startsWith("/admin/")) return <div dir="ltr">{children}</div>;
  return <WorkspaceProvider><LanguageProvider><AppShell>{children}</AppShell></LanguageProvider></WorkspaceProvider>;
}
