"use client";

import * as React from "react";
import {
  CheckCircle2,
  CloudOff,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import {
  isBrowserOffline,
  listOfflineQueue,
  removeOfflineItem,
  subscribeOfflineQueue,
  syncOfflineQueue,
  type OfflineQueueItem,
} from "@/lib/offline-queue";

const EMPTY_SERVER_QUEUE: OfflineQueueItem[] = [];

function subscribeOnlineStatus(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

function getServerQueueSnapshot(): OfflineQueueItem[] {
  return EMPTY_SERVER_QUEUE;
}

export function OfflineSyncBanner({
  variant = "inline",
  autoSync = true,
}: {
  variant?: "inline" | "mobile-strip";
  autoSync?: boolean;
}) {
  const { bumpDataRevision } = useWorkspace();
  const { t } = useLanguage();
  const isOnline = React.useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );
  const queue = React.useSyncExternalStore(
    subscribeOfflineQueue,
    listOfflineQueue,
    getServerQueueSnapshot
  );

  const [open, setOpen] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [justSyncedCount, setJustSyncedCount] = React.useState<number | null>(
    null
  );

  const handleSyncNow = React.useCallback(async () => {
    if (isBrowserOffline() || listOfflineQueue().length === 0) return;
    setSyncing(true);
    try {
      const result = await syncOfflineQueue();
      if (result.syncedCount > 0) {
        bumpDataRevision();
        window.dispatchEvent(
          new CustomEvent("hf:offline-synced", { detail: result.syncedCount })
        );
      }
    } finally {
      setSyncing(false);
    }
  }, [bumpDataRevision]);

  React.useEffect(() => {
    const onSynced = (event: Event) => {
      const count = (event as CustomEvent<number>).detail;
      if (typeof count === "number" && count > 0) {
        setJustSyncedCount(count);
        window.setTimeout(() => {
          setJustSyncedCount(null);
        }, 3200);
      }
    };
    window.addEventListener("hf:offline-synced", onSynced);
    return () => {
      window.removeEventListener("hf:offline-synced", onSynced);
    };
  }, []);

  const hasAutoRetryableItems = queue.some((item) => item.lastError === null);

  React.useEffect(() => {
    if (!autoSync || !isOnline || !hasAutoRetryableItems) return;
    const timer = window.setTimeout(() => {
      void handleSyncNow();
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [autoSync, isOnline, hasAutoRetryableItems, handleSyncNow]);

  React.useEffect(() => {
    if (!autoSync) return;
    const onReconnect = () => {
      if (listOfflineQueue().length > 0) {
        void handleSyncNow();
      }
    };
    window.addEventListener("online", onReconnect);
    return () => {
      window.removeEventListener("online", onReconnect);
    };
  }, [autoSync, handleSyncNow]);

  if (isOnline && queue.length === 0 && justSyncedCount === null && !syncing) {
    return null;
  }

  let pillBg = "bg-amber-pop text-[#141413]";
  let pillLabel = t("offline.offline");
  if (syncing) {
    pillLabel = t("offline.syncing");
  } else if (justSyncedCount !== null && queue.length === 0 && isOnline) {
    pillBg = "bg-mint text-[#141413]";
    pillLabel = `${t("offline.synced")} (${justSyncedCount})`;
  } else if (!isOnline && queue.length > 0) {
    pillLabel = `${t("offline.offline")} · ${queue.length} ${t("offline.queued")}`;
  } else if (queue.length > 0) {
    pillLabel = `${queue.length} ${t("offline.queued")}`;
  }

  const iconEl = syncing ? (
    <RefreshCw className="size-3.5 animate-spin" />
  ) : justSyncedCount !== null && queue.length === 0 && isOnline ? (
    <CheckCircle2 className="size-3.5" />
  ) : !isOnline ? (
    <WifiOff className="size-3.5" />
  ) : (
    <CloudOff className="size-3.5" />
  );

  return (
    <>
      {variant === "mobile-strip" ? (
        <div className="border-t border-border/15 px-4 py-1.5 md:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Offline sync status"
            className={`bento-pill bento-press flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-3.5 text-xs font-extrabold ${pillBg}`}
          >
            <span className="inline-flex items-center gap-2">
              {iconEl}
              <span>{pillLabel}</span>
            </span>
            <span className="text-[11px] font-bold underline underline-offset-2">
              {queue.length > 0 ? t("offline.viewQueue") : t("offline.status")}
            </span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Offline sync status"
          className={`bento-pill bento-press hidden min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-extrabold md:inline-flex ${pillBg}`}
        >
          {iconEl}
          <span className="whitespace-nowrap">{pillLabel}</span>
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bento-card max-h-[85vh] max-w-md overflow-y-auto border-[1.5px] border-border bg-card p-6 ring-0">
          <DialogHeader className="text-start">
            <DialogTitle className="font-display text-xl font-extrabold text-foreground">
              {t("offline.queueTitle")}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {isOnline ? t("offline.onlineDesc") : t("offline.offlineDesc")}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-2.5">
            {queue.length === 0 ? (
              <div className="rounded-xl border-[1.5px] border-dashed border-border/40 bg-secondary/50 p-4 text-center text-sm text-muted-foreground">
                {t("offline.allSynced")}
              </div>
            ) : (
              queue.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-xl border-[1.5px] border-border bg-background p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-border bg-amber-pop px-2 py-0.5 text-[10px] font-bold text-[#141413]">
                        {item.kind === "TRANSACTION"
                          ? t("offline.ledgerEntry")
                          : t("offline.workLog")}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-display text-sm font-bold text-foreground">
                      {item.label}
                    </p>
                    {item.lastError ? (
                      <p className="mt-1 text-xs font-semibold text-coral-strong">
                        {item.lastError}
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeOfflineItem(item.id)}
                    aria-label={`Discard ${item.label}`}
                    className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-coral-strong hover:bg-coral/15"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-xs font-bold text-foreground"
            >
              {t("common.close")}
            </button>
            <button
              type="button"
              disabled={!isOnline || syncing || queue.length === 0}
              onClick={() => void handleSyncNow()}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-bold text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`size-3.5 ${syncing ? "animate-spin" : ""}`}
              />
              <span>{syncing ? t("offline.syncing") : t("offline.syncNow")}</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
