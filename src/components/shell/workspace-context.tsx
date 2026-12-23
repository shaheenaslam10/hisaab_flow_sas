"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import type { WorkspaceTemplate, WorkspaceType } from "@/generated/prisma/client";
import type {
  CategoryItem,
  PartyBalanceItem,
  QuickActionId,
  QuickAddPrefill,
  WalletBalanceItem,
} from "@/lib/ledger-types";
import {
  clearOfflineMetaCaches,
  isBrowserOffline,
  saveWorkspaceMetaCache,
  setOfflineQueueUser,
} from "@/lib/offline-queue";
import type {
  AuthenticatedUserDTO,
  WorkspaceItemDTO,
} from "@/lib/mock-workspaces";

const ACTIVE_WS_STORAGE_KEY = "hf_active_workspace_id";
const PUBLIC_ROUTES = new Set(["/", "/login", "/register", "/welcome", "/download"]);

interface CreateWorkspaceInput {
  name: string;
  type: WorkspaceType;
  template: WorkspaceTemplate;
  templateCode?: string;
}

interface WorkspaceContextValue {
  authStatus: "loading" | "authenticated" | "unauthenticated";
  currentUser: AuthenticatedUserDTO | null;
  workspaces: WorkspaceItemDTO[];
  activeWorkspaceId: string | null;
  activeWorkspace: WorkspaceItemDTO | null;
  setActiveWorkspaceId: (id: string) => void;
  refreshAuth: () => Promise<void>;
  createWorkspace: (input: CreateWorkspaceInput) => Promise<WorkspaceItemDTO>;
  logout: () => Promise<void>;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  quickAddPrefill: QuickAddPrefill | null;
  openQuickAdd: (actionOrPrefill?: QuickActionId | QuickAddPrefill) => void;
  dataRevision: number;
  bumpDataRevision: () => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [authStatus, setAuthStatus] = React.useState<
    "loading" | "authenticated" | "unauthenticated"
  >("loading");
  const [currentUser, setCurrentUser] =
    React.useState<AuthenticatedUserDTO | null>(null);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceItemDTO[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = React.useState<
    string | null
  >(null);

  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [quickAddPrefill, setQuickAddPrefill] =
    React.useState<QuickAddPrefill | null>(null);
  const [dataRevision, setDataRevision] = React.useState(0);
  const [theme, setTheme] = React.useState<"light" | "dark">("light");

  const applyAuthPayload = React.useCallback(
    (
      user: AuthenticatedUserDTO | null,
      fetchedWorkspaces: WorkspaceItemDTO[]
    ) => {
      if (!user) {
        setOfflineQueueUser(null);
        setCurrentUser(null);
        setWorkspaces([]);
        setActiveWorkspaceIdState(null);
        setAuthStatus("unauthenticated");
        return;
      }

      setOfflineQueueUser(user.id);
      setCurrentUser(user);
      setWorkspaces(fetchedWorkspaces);

      setActiveWorkspaceIdState((prevId) => {
        const storedId =
          typeof window !== "undefined"
            ? window.localStorage.getItem(ACTIVE_WS_STORAGE_KEY)
            : null;
        const candidate = prevId ?? storedId;
        if (candidate && fetchedWorkspaces.some((w) => w.id === candidate)) {
          return candidate;
        }
        return fetchedWorkspaces[0]?.id ?? null;
      });

      setAuthStatus("authenticated");
    },
    []
  );

  const refreshAuth = React.useCallback(async () => {
    try {
      const res = await fetch("/api/v1/auth/me", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!res.ok) {
        applyAuthPayload(null, []);
        return;
      }

      const payload = (await res.json()) as {
        data: {
          user: AuthenticatedUserDTO;
          workspaces: WorkspaceItemDTO[];
        } | null;
      };

      if (!payload.data) {
        applyAuthPayload(null, []);
        return;
      }

      applyAuthPayload(payload.data.user, payload.data.workspaces);
    } catch {
      applyAuthPayload(null, []);
    }
  }, [applyAuthPayload]);

  React.useEffect(() => {
    let cancelled = false;

    fetch("/api/v1/auth/me", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const payload = (await res.json()) as {
          data: {
            user: AuthenticatedUserDTO;
            workspaces: WorkspaceItemDTO[];
          } | null;
        };
        return payload.data;
      })
      .then((data) => {
        if (cancelled) return;
        applyAuthPayload(data?.user ?? null, data?.workspaces ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        applyAuthPayload(null, []);
      });

    return () => {
      cancelled = true;
    };
  }, [applyAuthPayload]);

  React.useEffect(() => {
    if (
      authStatus === "unauthenticated" &&
      !PUBLIC_ROUTES.has(pathname) &&
      !pathname.startsWith("/join/")
    ) {
      router.replace("/login");
    }
  }, [authStatus, pathname, router]);

  // Pre-warm wallets/parties/categories in localStorage so Quick Add works even when opened cold offline
  React.useEffect(() => {
    if (authStatus !== "authenticated" || !activeWorkspaceId || isBrowserOffline()) {
      return;
    }
    let cancelled = false;
    Promise.all([
      fetch(`/api/v1/workspaces/${activeWorkspaceId}/wallets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/v1/workspaces/${activeWorkspaceId}/parties`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/v1/workspaces/${activeWorkspaceId}/categories`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([wRes, pRes, cRes]) => {
        if (cancelled || !wRes?.data || !pRes?.data || !cRes?.data) return;
        saveWorkspaceMetaCache(activeWorkspaceId, {
          wallets: wRes.data as WalletBalanceItem[],
          parties: pRes.data as PartyBalanceItem[],
          categories: cRes.data as CategoryItem[],
        });
      })
      .catch(() => {
        // Ignore offline/network errors during background warm-up
      });

    return () => {
      cancelled = true;
    };
  }, [authStatus, activeWorkspaceId, dataRevision]);

  const setActiveWorkspaceId = React.useCallback((id: string) => {
    setActiveWorkspaceIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_WS_STORAGE_KEY, id);
    }
  }, []);

  const createWorkspace = React.useCallback(
    async (input: CreateWorkspaceInput): Promise<WorkspaceItemDTO> => {
      const res = await fetch("/api/v1/workspaces", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      const payload = (await res.json()) as {
        data: WorkspaceItemDTO | null;
        error: { message: string } | null;
      };

      if (!res.ok || !payload.data) {
        throw new Error(payload.error?.message ?? "Could not create workspace");
      }

      const created = payload.data;
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(created.id);
      return created;
    },
    [setActiveWorkspaceId]
  );

  const logout = React.useCallback(async () => {
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => {});

    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACTIVE_WS_STORAGE_KEY);
    }
    clearOfflineMetaCaches();
    setOfflineQueueUser(null);
    setCurrentUser(null);
    setWorkspaces([]);
    setActiveWorkspaceIdState(null);
    setAuthStatus("unauthenticated");
    router.replace("/login");
    router.refresh();
  }, [router]);

  const openQuickAdd = React.useCallback(
    (actionOrPrefill?: QuickActionId | QuickAddPrefill) => {
      if (typeof actionOrPrefill === "string") {
        setQuickAddPrefill({ action: actionOrPrefill });
      } else {
        setQuickAddPrefill(actionOrPrefill ?? null);
      }
      setQuickAddOpen(true);
    },
    []
  );

  const bumpDataRevision = React.useCallback(() => {
    setDataRevision((prev) => prev + 1);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  );

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      authStatus,
      currentUser,
      workspaces,
      activeWorkspaceId,
      activeWorkspace,
      setActiveWorkspaceId,
      refreshAuth,
      createWorkspace,
      logout,
      quickAddOpen,
      setQuickAddOpen,
      quickAddPrefill,
      openQuickAdd,
      dataRevision,
      bumpDataRevision,
      theme,
      toggleTheme,
    }),
    [
      authStatus,
      currentUser,
      workspaces,
      activeWorkspaceId,
      activeWorkspace,
      setActiveWorkspaceId,
      refreshAuth,
      createWorkspace,
      logout,
      quickAddOpen,
      quickAddPrefill,
      openQuickAdd,
      dataRevision,
      bumpDataRevision,
      theme,
      toggleTheme,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return ctx;
}
