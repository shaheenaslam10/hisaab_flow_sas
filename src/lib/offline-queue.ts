import type {
  CategoryItem,
  PartyBalanceItem,
  WalletBalanceItem,
} from "@/lib/ledger-types";

export type OfflineQueueKind = "TRANSACTION" | "WORK_LOG";

export interface CachedWorkspaceMeta {
  wallets: WalletBalanceItem[];
  parties: PartyBalanceItem[];
  categories: CategoryItem[];
  updatedAt: string;
}

const META_CACHE_PREFIX = "hf_ws_meta_v1_";

export function readWorkspaceMetaCache(
  workspaceId: string
): CachedWorkspaceMeta | null {
  if (typeof window === "undefined" || !workspaceId) return null;
  try {
    const raw = window.localStorage.getItem(`${META_CACHE_PREFIX}${workspaceId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWorkspaceMeta>;
    if (
      !Array.isArray(parsed.wallets) ||
      !Array.isArray(parsed.parties) ||
      !Array.isArray(parsed.categories)
    ) {
      return null;
    }
    return {
      wallets: parsed.wallets,
      parties: parsed.parties,
      categories: parsed.categories,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function saveWorkspaceMetaCache(
  workspaceId: string,
  meta: Omit<CachedWorkspaceMeta, "updatedAt">
): void {
  if (typeof window === "undefined" || !workspaceId) return;
  try {
    const payload: CachedWorkspaceMeta = {
      ...meta,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      `${META_CACHE_PREFIX}${workspaceId}`,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export interface OfflineQueueItem {
  id: string;
  workspaceId: string;
  endpoint: string;
  label: string;
  kind: OfflineQueueKind;
  body: Record<string, unknown>;
  createdAt: string;
  lastError: string | null;
}

const STORAGE_KEY = "hf_offline_queue_v1";
export const OFFLINE_QUEUE_EVENT = "hf:offline-queue-changed";

let cachedRaw: string | null = null;
let cachedItems: OfflineQueueItem[] = [];
const EMPTY_QUEUE: OfflineQueueItem[] = [];

export function generateClientRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function isNetworkFailure(error: unknown): boolean {
  if (isBrowserOffline()) return true;
  return error instanceof TypeError;
}

function emitQueueChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OFFLINE_QUEUE_EVENT));
  }
}

export function listOfflineQueue(): OfflineQueueItem[] {
  if (typeof window === "undefined") return EMPTY_QUEUE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedItems;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY_QUEUE;
      return cachedItems;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedItems = EMPTY_QUEUE;
      return cachedItems;
    }
    cachedItems = parsed as OfflineQueueItem[];
    return cachedItems;
  } catch {
    return EMPTY_QUEUE;
  }
}

function saveOfflineQueue(items: OfflineQueueItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(items);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedItems = items;
    emitQueueChanged();
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineRequest(input: {
  workspaceId: string;
  endpoint: string;
  label: string;
  kind: OfflineQueueKind;
  body: Record<string, unknown>;
  id?: string;
}): OfflineQueueItem {
  const item: OfflineQueueItem = {
    id: input.id ?? generateClientRequestId(),
    workspaceId: input.workspaceId,
    endpoint: input.endpoint,
    label: input.label,
    kind: input.kind,
    body: input.body,
    createdAt: new Date().toISOString(),
    lastError: null,
  };
  const current = listOfflineQueue();
  saveOfflineQueue([...current, item]);
  return item;
}

export function removeOfflineItem(id: string): void {
  const current = listOfflineQueue();
  saveOfflineQueue(current.filter((item) => item.id !== id));
}

export interface SyncResult {
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
}

let activeSyncPromise: Promise<SyncResult> | null = null;

export async function syncOfflineQueue(): Promise<SyncResult> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    if (isBrowserOffline()) {
      const remaining = listOfflineQueue().length;
      return { syncedCount: 0, failedCount: 0, remainingCount: remaining };
    }

    const snapshot = [...listOfflineQueue()];
    if (snapshot.length === 0) {
      return { syncedCount: 0, failedCount: 0, remainingCount: 0 };
    }

    let syncedCount = 0;
    let failedCount = 0;
    const remaining: OfflineQueueItem[] = [];

    for (let i = 0; i < snapshot.length; i += 1) {
      const item = snapshot[i];
      try {
        const res = await fetch(item.endpoint, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.body),
        });

        if (res.ok) {
          syncedCount += 1;
          continue;
        }

        let errMsg = `Server returned ${res.status}`;
        try {
          const payload = (await res.json()) as {
            error?: { message?: string } | null;
          };
          if (payload.error?.message) {
            errMsg = payload.error.message;
          }
        } catch {
          // Non-JSON error body
        }

        failedCount += 1;
        remaining.push({ ...item, lastError: errMsg });
      } catch (err) {
        if (isNetworkFailure(err)) {
          // Stop trying further requests while offline; preserve order
          remaining.push(item, ...snapshot.slice(i + 1));
          break;
        }
        failedCount += 1;
        remaining.push({
          ...item,
          lastError: "Unexpected sync failure",
        });
      }
    }

    saveOfflineQueue(remaining);
    return {
      syncedCount,
      failedCount,
      remainingCount: remaining.length,
    };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export function subscribeOfflineQueue(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener(OFFLINE_QUEUE_EVENT, callback);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(OFFLINE_QUEUE_EVENT, callback);
    window.removeEventListener("storage", handleStorage);
  };
}
