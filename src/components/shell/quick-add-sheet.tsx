"use client";

import * as React from "react";
import {
  ArrowLeftRight,
  Banknote,
  Camera,
  Check,
  ChevronLeft,
  HandCoins,
  Handshake,
  Mic,
  MicOff,
  Plus,
  ReceiptText,
  Sparkles,
  Split,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import type { TransactionKind } from "@/generated/prisma/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useWorkspace } from "@/components/shell/workspace-context";
import { useLanguage } from "@/components/shell/language-context";
import type { I18nKey } from "@/lib/i18n";
import { getWorkspaceUiProfile } from "@/lib/workspace-modules";
import { isAiEnabled } from "@/lib/features";
import { compressImageToWebP } from "@/lib/image-compress";
import {
  enqueueOfflineRequest,
  generateClientRequestId,
  isBrowserOffline,
  isNetworkFailure,
  readWorkspaceMetaCache,
  saveWorkspaceMetaCache,
} from "@/lib/offline-queue";
import type { DraftTransaction } from "@/lib/plan-types";
import {
  formatPKR,
  type CategoryItem,
  type PartyBalanceItem,
  type QuickActionId,
  type QuickAddPrefill,
  type WalletBalanceItem,
} from "@/lib/ledger-types";

interface QuickActionConfig {
  id: QuickActionId;
  kind: TransactionKind;
  labelKey: I18nKey;
  helperKey: I18nKey;
  accentClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const QUICK_ACTIONS: QuickActionConfig[] = [
  {
    id: "log-expense",
    kind: "EXPENSE",
    labelKey: "action.logExpense",
    helperKey: "qa.helperExpense",
    accentClass: "bg-coral text-white",
    icon: ReceiptText,
  },
  {
    id: "record-sale",
    kind: "INCOME",
    labelKey: "action.recordSale",
    helperKey: "qa.helperSale",
    accentClass: "bg-mint text-[#141413]",
    icon: TrendingUp,
  },
  {
    id: "transfer-cash",
    kind: "TRANSFER",
    labelKey: "action.transferCash",
    helperKey: "qa.helperTransfer",
    accentClass: "bg-cobalt text-white",
    icon: ArrowLeftRight,
  },
  {
    id: "give-kharcha",
    kind: "ADVANCE_KHARCHA",
    labelKey: "action.giveKharcha",
    helperKey: "qa.helperKharcha",
    accentClass: "bg-amber-pop text-[#141413]",
    icon: HandCoins,
  },
  {
    id: "settle-due",
    kind: "SETTLEMENT",
    labelKey: "action.settleDue",
    helperKey: "qa.helperSettle",
    accentClass: "bg-[#141413] text-[#FAF8F4] dark:bg-[#F5F3EE] dark:text-[#141413]",
    icon: Handshake,
  },
  {
    id: "snap-bill",
    kind: "EXPENSE",
    labelKey: "action.snapBill",
    helperKey: "qa.helperSnapBill",
    accentClass: "bg-coral text-white",
    icon: Camera,
  },
];

interface SplitRow {
  rowId: string;
  walletId: string;
  amount: string;
  note: string;
}

function getActionConfig(id: QuickActionId | null): QuickActionConfig | null {
  if (!id) return null;
  return QUICK_ACTIONS.find((item) => item.id === id) ?? null;
}

function actionForTransactionKind(kind: TransactionKind): QuickActionId {
  if (kind === "INCOME") return "record-sale";
  if (kind === "TRANSFER") return "transfer-cash";
  if (kind === "ADVANCE_KHARCHA") return "give-kharcha";
  if (kind === "SETTLEMENT") return "settle-due";
  return "log-expense";
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function QuickAddPanel({
  workspaceId,
  workspaceName,
  prefill,
  onClose,
}: {
  workspaceId: string;
  workspaceName: string;
  prefill: QuickAddPrefill | null;
  onClose: () => void;
}) {
  const { bumpDataRevision, workspaces, activeWorkspace } = useWorkspace();
  const { t } = useLanguage();

  const workspaceProfile = React.useMemo(
    () => (activeWorkspace ? getWorkspaceUiProfile(activeWorkspace) : null),
    [activeWorkspace]
  );

  const isHomeOrPersonal = Boolean(workspaceProfile?.hideGiveKharcha);
  const isRetail = activeWorkspace?.template === "RETAIL_GENERAL";

  const visibleQuickActions = React.useMemo(
    () =>
      QUICK_ACTIONS.filter(
        (item) => !(isHomeOrPersonal && item.id === "give-kharcha")
      ).map((item) => {
        if (!isHomeOrPersonal) return item;
        if (item.id === "record-sale") {
          return {
            ...item,
            labelKey: "action.addIncome" as I18nKey,
            helperKey: "qa.helperIncomeHome" as I18nKey,
          };
        }
        if (item.id === "log-expense") {
          return { ...item, helperKey: "qa.helperExpenseHome" as I18nKey };
        }
        if (item.id === "transfer-cash") {
          return { ...item, helperKey: "qa.helperTransferHome" as I18nKey };
        }
        if (item.id === "settle-due") {
          return { ...item, helperKey: "qa.helperSettleHome" as I18nKey };
        }
        return item;
      }),
    [isHomeOrPersonal]
  );

  const otherTenantWorkspaces = React.useMemo(
    () =>
      workspaces.filter(
        (ws) =>
          ws.id !== workspaceId &&
          (!activeWorkspace || ws.tenantId === activeWorkspace.tenantId)
      ),
    [workspaces, workspaceId, activeWorkspace]
  );

  const [crossWorkspaceMode, setCrossWorkspaceMode] = React.useState(false);
  const [targetWorkspaceId, setTargetWorkspaceId] = React.useState(
    () => otherTenantWorkspaces[0]?.id ?? ""
  );
  const [targetWallets, setTargetWallets] = React.useState<WalletBalanceItem[]>(
    []
  );
  const [targetWalletId, setTargetWalletId] = React.useState("");

  React.useEffect(() => {
    if (!crossWorkspaceMode || !targetWorkspaceId || isBrowserOffline()) return;
    let cancelled = false;
    fetch(`/api/v1/workspaces/${targetWorkspaceId}/wallets`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((payload) => {
        if (cancelled) return;
        const list = (payload.data ?? []) as WalletBalanceItem[];
        setTargetWallets(list);
        const firstCash =
          list.find((w) => !w.isExternalCustodian)?.id ?? list[0]?.id ?? "";
        setTargetWalletId(firstCash);
      })
      .catch(() => {
        if (!cancelled) {
          setTargetWallets([]);
          setTargetWalletId("");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [crossWorkspaceMode, targetWorkspaceId]);

  const cachedMeta = React.useMemo(
    () => readWorkspaceMetaCache(workspaceId),
    [workspaceId]
  );

  const initialDefaultCash =
    cachedMeta?.wallets.find((w) => !w.isExternalCustodian)?.id ??
    cachedMeta?.wallets[0]?.id ??
    "";
  const initialSecondWallet =
    cachedMeta?.wallets.find((w) => w.id !== initialDefaultCash)?.id ??
    initialDefaultCash;

  const [wallets, setWallets] = React.useState<WalletBalanceItem[]>(
    () => cachedMeta?.wallets ?? []
  );
  const [parties, setParties] = React.useState<PartyBalanceItem[]>(
    () => cachedMeta?.parties ?? []
  );
  const [categories, setCategories] = React.useState<CategoryItem[]>(
    () => cachedMeta?.categories ?? []
  );
  const [metaLoaded, setMetaLoaded] = React.useState(
    () => Boolean(cachedMeta) || isBrowserOffline()
  );

  const [stepAction, setStepAction] = React.useState<QuickActionId | null>(
    prefill?.action ?? null
  );
  const submitLockRef = React.useRef(false);
  const draftClientRequestIdRef = React.useRef<string>(
    generateClientRequestId()
  );

  React.useEffect(() => {
    submitLockRef.current = false;
    draftClientRequestIdRef.current = generateClientRequestId();
  }, [stepAction, workspaceId]);
  const [totalAmount, setTotalAmount] = React.useState(prefill?.amount ?? "");
  const [title, setTitle] = React.useState(prefill?.title ?? "");
  const [notes, setNotes] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [partyId, setPartyId] = React.useState(prefill?.partyId ?? "");
  const [settleDirection, setSettleDirection] = React.useState<
    "receive" | "pay"
  >(prefill?.settleDirection ?? "pay");

  // Single-wallet vs Split-wallet state
  const [splitEnabled, setSplitEnabled] = React.useState(false);
  const [primaryWalletId, setPrimaryWalletId] = React.useState(
    prefill?.isCustodianSettlement
      ? initialDefaultCash
      : (prefill?.walletId ?? initialDefaultCash)
  );
  const [destWalletId, setDestWalletId] = React.useState(
    prefill?.isCustodianSettlement
      ? (prefill?.walletId ?? initialSecondWallet)
      : initialSecondWallet
  );
  const [splitRows, setSplitRows] = React.useState<SplitRow[]>([
    { rowId: "r-1", walletId: initialDefaultCash, amount: "", note: "" },
    { rowId: "r-2", walletId: initialSecondWallet, amount: "", note: "" },
  ]);

  const [submitting, setSubmitting] = React.useState(false);
  const [uploadingReceipt, setUploadingReceipt] = React.useState(false);
  const [receiptAttachment, setReceiptAttachment] = React.useState<{
    id: string;
    url: string;
    sizeKb: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Sprint 5 AI Voice / Text / Photo Smart Fill state
  const [smartPrompt, setSmartPrompt] = React.useState("");
  const [parsingDraft, setParsingDraft] = React.useState(false);
  const [smartFilledBadge, setSmartFilledBadge] = React.useState<string | null>(
    null
  );
  const [listening, setListening] = React.useState(false);
  const speechRef = React.useRef<SpeechRecognitionInstance | null>(null);
  const hasSpeechApi = getSpeechRecognitionCtor() !== null;

  const applyDraft = (draft: DraftTransaction) => {
    setStepAction(actionForTransactionKind(draft.kind));
    if (draft.totalAmount) setTotalAmount(draft.totalAmount);
    if (draft.title) setTitle(draft.title);
    if (draft.walletId) setPrimaryWalletId(draft.walletId);
    if (draft.toWalletId) setDestWalletId(draft.toWalletId);
    if (draft.partyId) setPartyId(draft.partyId);
    if (draft.categoryId) setCategoryId(draft.categoryId);
    if (draft.notes) setNotes(draft.notes);
    setSmartFilledBadge(
      draft.source === "ai"
        ? t("qa.aiFilledBadge")
        : t("qa.smartFilledBadge")
    );
  };

  const runSmartFill = async (params: {
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
  }) => {
    if (!params.text?.trim() && !params.imageBase64) return;
    setParsingDraft(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/ai/draft`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const payload = (await res.json()) as {
        data: DraftTransaction | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not parse draft");
        return;
      }
      applyDraft(payload.data);
    } catch {
      setErrorMsg("Network error running Smart Fill");
    } finally {
      setParsingDraft(false);
    }
  };

  const toggleVoiceInput = () => {
    if (listening && speechRef.current) {
      speechRef.current.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = "ur-PK";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (transcript) {
        setSmartPrompt(transcript);
        void runSmartFill({ text: transcript });
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    speechRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleSmartReceiptSnap = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setParsingDraft(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file);
      const [base64, uploadRes] = await Promise.all([
        fileToBase64(compressed),
        (() => {
          const fd = new FormData();
          fd.append("file", compressed);
          fd.append("entityType", "TRANSACTION");
          return fetch(`/api/v1/workspaces/${workspaceId}/uploads`, {
            method: "POST",
            credentials: "include",
            body: fd,
          });
        })(),
      ]);

      if (uploadRes.ok) {
        const upPayload = (await uploadRes.json()) as {
          data: { id: string; url: string; sizeBytes: number } | null;
        };
        if (upPayload.data) {
          setReceiptAttachment({
            id: upPayload.data.id,
            url: upPayload.data.url,
            sizeKb: Math.max(1, Math.round(upPayload.data.sizeBytes / 1024)),
          });
        }
      }

      await runSmartFill({
        text: smartPrompt.trim() || undefined,
        imageBase64: base64,
        imageMimeType: compressed.type || "image/webp",
      });
    } catch {
      setErrorMsg("Could not scan receipt photo");
    } finally {
      setUploadingReceipt(false);
      setParsingDraft(false);
    }
  };

  const handleReceiptChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file);
      const formData = new FormData();
      formData.append("file", compressed);
      formData.append("entityType", "TRANSACTION");
      const res = await fetch(`/api/v1/workspaces/${workspaceId}/uploads`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const payload = (await res.json()) as {
        data: { id: string; url: string; sizeBytes: number } | null;
        error: { message: string } | null;
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Receipt upload failed");
        return;
      }
      setReceiptAttachment({
        id: payload.data.id,
        url: payload.data.url,
        sizeKb: Math.max(1, Math.round(payload.data.sizeBytes / 1024)),
      });
    } catch {
      setErrorMsg("Could not compress or upload receipt photo");
    } finally {
      setUploadingReceipt(false);
    }
  };

  React.useEffect(() => {
    if (isBrowserOffline()) {
      return;
    }
    let cancelled = false;
    Promise.all([
      fetch(`/api/v1/workspaces/${workspaceId}/wallets`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/parties`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(`/api/v1/workspaces/${workspaceId}/categories`, {
        credentials: "include",
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([wRes, pRes, cRes]) => {
        if (cancelled) return;
        const loadedWallets = (wRes.data ?? []) as WalletBalanceItem[];
        const loadedParties = (pRes.data ?? []) as PartyBalanceItem[];
        const loadedCategories = (cRes.data ?? []) as CategoryItem[];

        setWallets(loadedWallets);
        setParties(loadedParties);
        setCategories(loadedCategories);
        saveWorkspaceMetaCache(workspaceId, {
          wallets: loadedWallets,
          parties: loadedParties,
          categories: loadedCategories,
        });

        const defaultCashWallet =
          loadedWallets.find((w) => !w.isExternalCustodian)?.id ??
          loadedWallets[0]?.id ??
          "";
        const secondWallet =
          loadedWallets.find((w) => w.id !== defaultCashWallet)?.id ??
          defaultCashWallet;

        setPrimaryWalletId((prev) => prev || defaultCashWallet);
        setDestWalletId((prev) => prev || secondWallet);
        setSplitRows((prev) =>
          prev.map((row, idx) => ({
            ...row,
            walletId: row.walletId || (idx === 0 ? defaultCashWallet : secondWallet),
          }))
        );
        setMetaLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setMetaLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const activeConfig = getActionConfig(stepAction);

  const relevantCategories = React.useMemo(() => {
    if (!activeConfig) return categories;
    if (activeConfig.kind === "INCOME") {
      return categories.filter((c) => c.kind === "INCOME");
    }
    if (activeConfig.kind === "EXPENSE") {
      return categories.filter((c) => c.kind === "EXPENSE");
    }
    if (activeConfig.kind === "ADVANCE_KHARCHA") {
      return categories.filter((c) => c.kind === "KHARCHA" || c.kind === "EXPENSE");
    }
    return categories;
  }, [activeConfig, categories]);

  const parsedTotal = Number(totalAmount) || 0;
  const allocatedSplit = splitRows.reduce(
    (sum, row) => sum + (Number(row.amount) || 0),
    0
  );
  const remainingUnallocated = Math.max(
    0,
    Math.round((parsedTotal - allocatedSplit) * 100) / 100
  );

  const canSplitWallets =
    stepAction === "record-sale" ||
    stepAction === "log-expense" ||
    stepAction === "snap-bill" ||
    stepAction === "settle-due";

  const addSplitRow = () => {
    const fallbackWallet = wallets[0]?.id ?? "";
    setSplitRows((prev) => [
      ...prev,
      {
        rowId: `r-${Date.now()}`,
        walletId: fallbackWallet,
        amount: "",
        note: "",
      },
    ]);
  };

  const removeSplitRow = (rowId: string) => {
    setSplitRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  const updateSplitRow = (
    rowId: string,
    field: "walletId" | "amount" | "note",
    value: string
  ) => {
    setSplitRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r))
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeConfig || submitLockRef.current) return;
    setErrorMsg(null);

    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      setErrorMsg("Enter a valid amount greater than 0");
      return;
    }

    const finalTitle = title.trim() || t(activeConfig.labelKey);
    const lines: Array<{
      walletId?: string;
      partyId?: string;
      amountDelta: string;
      lineNote?: string;
    }> = [];

    if (stepAction === "transfer-cash") {
      if (crossWorkspaceMode) {
        const resolvedDestWs = targetWorkspaceId || otherTenantWorkspaces[0]?.id;
        if (!primaryWalletId || !resolvedDestWs || !targetWalletId) {
          setErrorMsg(
            "Select source wallet, destination workspace, and destination wallet"
          );
          return;
        }
        submitLockRef.current = true;
        setSubmitting(true);
        let succeeded = false;
        try {
          const res = await fetch("/api/v1/transfers/cross-workspace", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fromWorkspaceId: workspaceId,
              fromWalletId: primaryWalletId,
              toWorkspaceId: resolvedDestWs,
              toWalletId: targetWalletId,
              amount: parsedTotal.toFixed(2),
              title: title.trim() || undefined,
              notes: notes.trim() || null,
            }),
          });
          const payload = (await res.json()) as {
            data: unknown;
            error: { message: string } | null;
          };
          if (!res.ok || !payload.data) {
            setErrorMsg(
              payload.error?.message ?? "Cross-workspace transfer failed"
            );
            return;
          }
          succeeded = true;
          const destName =
            otherTenantWorkspaces.find((w) => w.id === resolvedDestWs)?.name ??
            "destination workspace";
          bumpDataRevision();
          setSuccessMsg(
            `Transferred ${formatPKR(parsedTotal)} to ${destName}`
          );
          window.setTimeout(() => {
            onClose();
          }, 700);
        } catch {
          setErrorMsg("Network error executing cross-workspace transfer");
        } finally {
          if (!succeeded) {
            submitLockRef.current = false;
          }
          setSubmitting(false);
        }
        return;
      }

      if (!primaryWalletId || !destWalletId || primaryWalletId === destWalletId) {
        setErrorMsg("Choose two different wallets for a cash transfer");
        return;
      }
      lines.push(
        {
          walletId: primaryWalletId,
          amountDelta: (-parsedTotal).toFixed(2),
          lineNote: "Transfer out",
        },
        {
          walletId: destWalletId,
          amountDelta: parsedTotal.toFixed(2),
          lineNote: "Transfer in",
        }
      );
    } else if (stepAction === "give-kharcha") {
      if (!primaryWalletId) {
        setErrorMsg("Select a wallet to pay kharcha from");
        return;
      }
      if (!partyId) {
        setErrorMsg("Select the worker or driver receiving kharcha");
        return;
      }
      lines.push(
        {
          walletId: primaryWalletId,
          amountDelta: (-parsedTotal).toFixed(2),
          lineNote: "Kharcha paid",
        },
        {
          partyId,
          amountDelta: parsedTotal.toFixed(2),
          lineNote: "Advance kharcha balance",
        }
      );
    } else if (stepAction === "settle-due") {
      if (!partyId) {
        setErrorMsg("Select the party you are settling with");
        return;
      }
      const isIncoming = settleDirection === "receive";
      if (splitEnabled) {
        const validRows = splitRows.filter(
          (r) => r.walletId && (Number(r.amount) || 0) > 0
        );
        if (validRows.length === 0) {
          setErrorMsg("Enter at least one wallet split amount");
          return;
        }
        const sumSplit = validRows.reduce(
          (s, r) => s + (Number(r.amount) || 0),
          0
        );
        if (Math.abs(sumSplit - parsedTotal) > 0.01) {
          setErrorMsg(
            `Wallet split total (${formatPKR(sumSplit)}) must match settlement amount (${formatPKR(parsedTotal)})`
          );
          return;
        }
        for (const r of validRows) {
          const amt = Number(r.amount);
          lines.push({
            walletId: r.walletId,
            amountDelta: (isIncoming ? amt : -amt).toFixed(2),
            lineNote: r.note.trim() || undefined,
          });
        }
      } else {
        if (!primaryWalletId) {
          setErrorMsg("Select a wallet for this settlement");
          return;
        }
        lines.push({
          walletId: primaryWalletId,
          amountDelta: (isIncoming ? parsedTotal : -parsedTotal).toFixed(2),
        });
      }
      lines.push({
        partyId,
        amountDelta: (isIncoming ? -parsedTotal : parsedTotal).toFixed(2),
        lineNote: isIncoming ? "Receivable settled" : "Payable settled",
      });
    } else if (
      stepAction === "record-sale" ||
      stepAction === "log-expense" ||
      stepAction === "snap-bill"
    ) {
      const isIncome = stepAction === "record-sale";

      if (splitEnabled) {
        const validRows = splitRows.filter(
          (r) => r.walletId && (Number(r.amount) || 0) > 0
        );
        const sumSplit = validRows.reduce(
          (s, r) => s + (Number(r.amount) || 0),
          0
        );
        if (sumSplit > parsedTotal + 0.01) {
          setErrorMsg("Split wallet amounts cannot exceed total amount");
          return;
        }
        for (const r of validRows) {
          const amt = Number(r.amount);
          lines.push({
            walletId: r.walletId,
            amountDelta: (isIncome ? amt : -amt).toFixed(2),
            lineNote: r.note.trim() || undefined,
          });
        }
        const remainder = Math.round((parsedTotal - sumSplit) * 100) / 100;
        if (remainder > 0.01) {
          if (!partyId) {
            setErrorMsg(
              `Remaining ${formatPKR(remainder)} credit/due needs a Party selected`
            );
            return;
          }
          lines.push({
            partyId,
            amountDelta: (isIncome ? remainder : -remainder).toFixed(2),
            lineNote: isIncome
              ? "Remaining customer balance due"
              : "Remaining unpaid payable",
          });
        }
      } else if (wallets.length > 0 && primaryWalletId) {
        lines.push({
          walletId: primaryWalletId,
          amountDelta: (isIncome ? parsedTotal : -parsedTotal).toFixed(2),
        });
      } else if (partyId) {
        // Contributor / credit-only flow (e.g. Polish worker submitting bill)
        lines.push({
          partyId,
          amountDelta: (isIncome ? parsedTotal : -parsedTotal).toFixed(2),
        });
      } else {
        setErrorMsg("Select a wallet or party for this entry");
        return;
      }
    }

    submitLockRef.current = true;
    setSubmitting(true);
    const clientRequestId = draftClientRequestIdRef.current;
    const requestEndpoint = `/api/v1/workspaces/${workspaceId}/transactions`;
    const requestBody: Record<string, unknown> = {
      kind: activeConfig.kind,
      totalAmount: parsedTotal.toFixed(2),
      title: finalTitle,
      notes: notes.trim() || null,
      categoryId: categoryId || null,
      partyId: partyId || null,
      attachmentId: receiptAttachment?.id,
      clientRequestId,
      lines,
    };

    const queueOffline = () => {
      enqueueOfflineRequest({
        id: clientRequestId,
        workspaceId,
        endpoint: requestEndpoint,
        label: `${finalTitle} (${formatPKR(parsedTotal)})`,
        kind: "TRANSACTION",
        body: requestBody,
      });
      setSuccessMsg(
        `Saved offline (${formatPKR(parsedTotal)}) — will sync automatically`
      );
      window.setTimeout(() => {
        onClose();
      }, 750);
    };

    if (isBrowserOffline()) {
      queueOffline();
      setSubmitting(false);
      return;
    }

    let completed = false;
    try {
      const res = await fetch(requestEndpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      const payload = (await res.json()) as {
        data: { status: string } | null;
        error: { message: string } | null;
      };

      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message ?? "Could not save transaction");
        return;
      }

      completed = true;
      bumpDataRevision();
      setSuccessMsg(
        payload.data.status === "PENDING"
          ? `Submitted for approval (${formatPKR(parsedTotal)})`
          : `${t(activeConfig.labelKey)} (${formatPKR(parsedTotal)})`
      );
      window.setTimeout(() => {
        onClose();
      }, 600);
    } catch (err) {
      if (isNetworkFailure(err)) {
        completed = true;
        queueOffline();
        return;
      }
      setErrorMsg("Network error while saving entry");
    } finally {
      if (!completed) {
        submitLockRef.current = false;
      }
      setSubmitting(false);
    }
  };

  return (
    <>
      <SheetHeader className="border-b border-border/15 px-5 pt-4 pb-4 text-start">
        <div className="flex items-center gap-2">
          {activeConfig ? (
            <button
              type="button"
              onClick={() => {
                setStepAction(null);
                setCrossWorkspaceMode(false);
                setTotalAmount("");
                setTitle("");
                setNotes("");
                setPartyId("");
                setCategoryId("");
                setSmartFilledBadge(null);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="bento-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border-[1.5px] border-border bg-secondary text-foreground"
              aria-label="Back to shortcuts"
            >
              <ChevronLeft className="size-5 rtl:rotate-180" />
            </button>
          ) : null}
          <div>
            <SheetTitle className="font-display text-xl font-bold tracking-tight text-foreground">
              {activeConfig
                ? t(
                    isHomeOrPersonal && activeConfig.id === "record-sale"
                      ? "action.addIncome"
                      : activeConfig.labelKey
                  )
                : t("nav.quickAdd")}
            </SheetTitle>
            <SheetDescription className="text-sm text-muted-foreground">
              {t("qa.postingTo")} {workspaceName}
            </SheetDescription>
          </div>
        </div>
      </SheetHeader>

      <div className="overflow-y-auto px-5 py-4 space-y-4">
        {/* Smart Fill Strip (Gated behind ENABLE_AI / NEXT_PUBLIC_ENABLE_AI — off by default) */}
        {isAiEnabled() ? (
        <div className="rounded-2xl border-[1.5px] border-border bg-amber-soft/45 p-3 dark:bg-amber-soft/25">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold text-foreground">
              <Sparkles className="size-3.5 text-cobalt" />
              <span>{t("qa.smartFillHeader")}</span>
            </span>
            {smartFilledBadge ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-mint px-2.5 py-0.5 text-[10px] font-bold text-[#141413]">
                <Check className="size-3" />
                <span>{smartFilledBadge}</span>
              </span>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              placeholder={
                isHomeOrPersonal
                  ? t("qa.smartFillHomePlaceholder")
                  : isRetail
                    ? t("qa.smartFillRetailPlaceholder")
                    : t("qa.smartFillPlaceholder")
              }
              value={smartPrompt}
              onChange={(e) => setSmartPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runSmartFill({ text: smartPrompt });
                }
              }}
              className="min-h-11 min-w-0 flex-1 rounded-xl border-[1.5px] border-border bg-card px-3 text-xs font-medium text-foreground focus:outline-2 focus:outline-cobalt"
            />

            {hasSpeechApi ? (
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={listening ? "Stop voice input" : "Speak transaction"}
                className={`bento-press flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border-[1.5px] border-border ${
                  listening
                    ? "bg-coral text-white"
                    : "bg-card text-foreground hover:bg-secondary"
                }`}
              >
                {listening ? (
                  <MicOff className="size-4" />
                ) : (
                  <Mic className="size-4" />
                )}
              </button>
            ) : null}

            <label
              aria-label="Snap receipt for Smart Fill"
              className="bento-press flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border-[1.5px] border-border bg-card text-foreground hover:bg-secondary"
            >
              <Camera className="size-4 text-coral" />
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleSmartReceiptSnap(e)}
                disabled={parsingDraft}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              disabled={parsingDraft || !smartPrompt.trim()}
              onClick={() => void runSmartFill({ text: smartPrompt })}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl bg-cobalt px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              <Sparkles className="size-3.5" />
              <span>{parsingDraft ? t("qa.parsing") : t("qa.magicFill")}</span>
            </button>
          </div>
        </div>
        ) : null}

        {!activeConfig ? (
          <div className="space-y-3">
            {otherTenantWorkspaces.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCrossWorkspaceMode(true);
                  if (!targetWorkspaceId && otherTenantWorkspaces[0]) {
                    setTargetWorkspaceId(otherTenantWorkspaces[0].id);
                  }
                  setStepAction("transfer-cash");
                }}
                className="bento-card bento-press flex min-h-14 w-full cursor-pointer items-center gap-3.5 bg-mint/25 p-3.5 text-start hover:bg-mint/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-border bg-cobalt text-white">
                  <ArrowLeftRight className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-sm font-extrabold text-foreground">
                    {t("space.transferOtherSpace")}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {t("space.transferOtherSpaceSub")}
                  </span>
                </span>
              </button>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleQuickActions.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === "transfer-cash") {
                        setCrossWorkspaceMode(false);
                      }
                      setStepAction(item.id);
                    }}
                    className="bento-card bento-press flex min-h-16 cursor-pointer items-center gap-3.5 p-3.5 text-start hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
                  >
                    <span
                      className={`flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-border ${item.accentClass}`}
                    >
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-base font-bold text-foreground">
                        {t(item.labelKey)}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {t(item.helperKey)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {successMsg ? (
              <div className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-border bg-mint px-4 py-3 text-sm font-semibold text-[#141413]">
                <Check className="size-5 shrink-0" />
                <span>{successMsg}</span>
              </div>
            ) : null}

            {/* Total Amount + Title */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qa-amount"
                  className="mb-1.5 block text-sm font-semibold text-foreground"
                >
                  {t("qa.totalAmount")}
                </label>
                <div className="relative">
                  <Banknote className="pointer-events-none absolute top-1/2 start-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="qa-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="1"
                    placeholder="0"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className="tabular-nums min-h-12 w-full rounded-xl border-[1.5px] border-border bg-background ps-11 pe-3.5 font-display text-xl font-bold text-foreground focus:outline-2 focus:outline-cobalt"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="qa-title"
                  className="mb-1.5 block text-sm font-semibold text-foreground"
                >
                  {t("qa.titleLabel")}
                </label>
                <input
                  id="qa-title"
                  type="text"
                  placeholder={t(activeConfig.helperKey)}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-12 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                  required
                />
              </div>
            </div>

            {/* Settle Direction Toggle */}
            {stepAction === "settle-due" ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettleDirection("receive")}
                  className={`bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                    settleDirection === "receive"
                      ? "bento-pill border-border bg-mint text-[#141413]"
                      : "border-border/30 bg-secondary text-foreground"
                  }`}
                >
                  {t("qa.receivedFromParty")}
                </button>
                <button
                  type="button"
                  onClick={() => setSettleDirection("pay")}
                  className={`bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] text-xs font-bold ${
                    settleDirection === "pay"
                      ? "bento-pill border-border bg-coral text-white"
                      : "border-border/30 bg-secondary text-foreground"
                  }`}
                >
                  {t("qa.paidToParty")}
                </button>
              </div>
            ) : null}

            {/* Party & Category Selectors */}
            {stepAction !== "transfer-cash" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="qa-party"
                    className="mb-1.5 block text-sm font-semibold text-foreground"
                  >
                    {stepAction === "give-kharcha" || stepAction === "settle-due"
                      ? t("qa.partyRequired")
                      : t("qa.partyOptional")}
                  </label>
                  <select
                    id="qa-party"
                    value={partyId}
                    onChange={(e) => setPartyId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                  >
                    <option value="">{t("common.none")}</option>
                    {parties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatPKR(p.currentBalance)})
                      </option>
                    ))}
                  </select>
                </div>

                {stepAction !== "settle-due" ? (
                  <div>
                    <label
                      htmlFor="qa-category"
                      className="mb-1.5 block text-sm font-semibold text-foreground"
                    >
                      {t("qa.category")}
                    </label>
                    <select
                      id="qa-category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                    >
                      <option value="">{t("qa.selectCategory")}</option>
                      {relevantCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Transfer Wallets OR Single/Split Wallets */}
            {stepAction === "transfer-cash" ? (
              <div className="space-y-3 rounded-2xl border-[1.5px] border-border/30 bg-secondary/40 p-3.5">
                {otherTenantWorkspaces.length > 0 ? (
                  <label className="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/40 bg-card px-3 py-2">
                    <div>
                      <span className="block text-xs font-extrabold text-foreground">
                        {t("qa.crossWorkspaceTitle")}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {t("qa.crossWorkspaceSub")}
                      </span>
                    </div>
                    <input
                      id="qa-cross-ws"
                      type="checkbox"
                      checked={crossWorkspaceMode}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setCrossWorkspaceMode(checked);
                        if (checked && !targetWorkspaceId && otherTenantWorkspaces[0]) {
                          setTargetWorkspaceId(otherTenantWorkspaces[0].id);
                        }
                      }}
                      className="size-5 accent-[#3B5BFF]"
                    />
                  </label>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="qa-from-wallet"
                      className="mb-1.5 block text-sm font-semibold text-foreground"
                    >
                      {t("qa.fromWallet")} ({workspaceName})
                    </label>
                    <select
                      id="qa-from-wallet"
                      value={primaryWalletId}
                      onChange={(e) => setPrimaryWalletId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({formatPKR(w.currentBalance)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {crossWorkspaceMode ? (
                    <>
                      <div>
                        <label
                          htmlFor="qa-dest-ws"
                          className="mb-1.5 block text-sm font-semibold text-foreground"
                        >
                          {t("qa.destWorkspace")}
                        </label>
                        <select
                          id="qa-dest-ws"
                          value={targetWorkspaceId}
                          onChange={(e) => setTargetWorkspaceId(e.target.value)}
                          className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm font-semibold text-foreground focus:outline-2 focus:outline-cobalt"
                        >
                          {otherTenantWorkspaces.map((ws) => (
                            <option key={ws.id} value={ws.id}>
                              {ws.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="qa-dest-ws-wallet"
                          className="mb-1.5 block text-sm font-semibold text-foreground"
                        >
                          {t("qa.destWallet")}
                        </label>
                        <select
                          id="qa-dest-ws-wallet"
                          value={targetWalletId}
                          onChange={(e) => setTargetWalletId(e.target.value)}
                          className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                        >
                          {targetWallets.length === 0 ? (
                            <option value="">{t("qa.noDestWallets")}</option>
                          ) : (
                            targetWallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({formatPKR(w.currentBalance)})
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </>
                  ) : (
                    <div>
                      <label
                        htmlFor="qa-to-wallet"
                        className="mb-1.5 block text-sm font-semibold text-foreground"
                      >
                        {t("qa.toWallet")}
                      </label>
                      <select
                        id="qa-to-wallet"
                        value={destWalletId}
                        onChange={(e) => setDestWalletId(e.target.value)}
                        className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                      >
                        {wallets.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({formatPKR(w.currentBalance)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            ) : wallets.length > 0 ? (
              <div className="space-y-3 rounded-2xl border-[1.5px] border-border/30 bg-secondary/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-foreground">
                    {splitEnabled ? t("qa.splitAcrossWallets") : t("qa.walletLabel")}
                  </span>
                  {canSplitWallets ? (
                    <button
                      type="button"
                      onClick={() => setSplitEnabled((prev) => !prev)}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-border px-3 text-xs font-bold ${
                        splitEnabled
                          ? "bg-cobalt text-white"
                          : "bg-card text-foreground hover:bg-secondary"
                      }`}
                    >
                      <Split className="size-3.5" />
                      <span>
                        {splitEnabled
                          ? t("qa.useSingleWallet")
                          : t("qa.addSplitToggle")}
                      </span>
                    </button>
                  ) : null}
                </div>

                {!splitEnabled ? (
                  <select
                    aria-label="Select wallet"
                    value={primaryWalletId}
                    onChange={(e) => setPrimaryWalletId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-card px-3 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatPKR(w.currentBalance)})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="space-y-2.5">
                    {splitRows.map((row) => (
                      <div
                        key={row.rowId}
                        className="grid grid-cols-12 items-center gap-2"
                      >
                        <select
                          aria-label="Split wallet"
                          value={row.walletId}
                          onChange={(e) =>
                            updateSplitRow(row.rowId, "walletId", e.target.value)
                          }
                          className="col-span-6 min-h-11 rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-semibold text-foreground"
                        >
                          {wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          placeholder={t("common.amountPlaceholder")}
                          value={row.amount}
                          onChange={(e) =>
                            updateSplitRow(row.rowId, "amount", e.target.value)
                          }
                          className="tabular-nums col-span-4 min-h-11 rounded-xl border-[1.5px] border-border bg-card px-2.5 text-xs font-bold text-foreground"
                        />
                        <button
                          type="button"
                          onClick={() => removeSplitRow(row.rowId)}
                          aria-label="Remove split row"
                          className="col-span-2 flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-border/30 bg-card text-muted-foreground hover:text-coral-strong"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={addSplitRow}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground hover:bg-secondary"
                      >
                        <Plus className="size-3.5" />
                        <span>{t("qa.addWalletLine")}</span>
                      </button>

                      <span className="tabular-nums text-xs font-semibold text-muted-foreground">
                        {t("qa.walletsSum")}:{" "}
                        <span dir="ltr">{formatPKR(allocatedSplit)}</span>
                        {remainingUnallocated > 0.01 ? (
                          <>
                            {" "}
                            | {t("qa.creditDue")}:{" "}
                            <span dir="ltr">
                              {formatPKR(remainingUnallocated)}
                            </span>
                          </>
                        ) : (
                          ` | ${t("qa.fullyAllocated")}`
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : metaLoaded ? (
              <p className="rounded-xl border border-border/30 bg-amber-soft/50 px-3.5 py-2.5 text-xs font-semibold text-foreground">
                {t("qa.noWalletsNotice")}
              </p>
            ) : null}

            {stepAction === "log-expense" ||
            stepAction === "record-sale" ||
            stepAction === "snap-bill" ? (
              <div className="rounded-2xl border-[1.5px] border-dashed border-border/60 bg-secondary/40 p-3">
                {receiptAttachment ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={receiptAttachment.url}
                        alt="Receipt preview"
                        className="size-12 rounded-xl border border-border object-cover"
                      />
                      <div>
                        <p className="text-xs font-bold text-mint-strong">
                          {t("qa.billPhotoReady")} ({receiptAttachment.sizeKb} KB WebP)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t("qa.willAttachLedger")}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptAttachment(null)}
                      aria-label="Remove receipt photo"
                      className="flex size-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 text-xs font-bold text-foreground">
                    <Camera className="size-4 text-coral" />
                    <span>
                      {uploadingReceipt
                        ? t("qa.compressingReceipt")
                        : t("qa.attachReceipt")}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => void handleReceiptChange(e)}
                      disabled={uploadingReceipt}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="qa-notes"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                {t("common.notesOptional")}
              </label>
              <input
                id="qa-notes"
                type="text"
                placeholder={t("qa.notesPlaceholder")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-background px-3.5 text-sm text-foreground focus:outline-2 focus:outline-cobalt"
              />
            </div>

            {errorMsg ? (
              <p className="text-sm font-semibold text-coral-strong" role="alert">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStepAction(null)}
                className="bento-press min-h-11 cursor-pointer rounded-xl border-[1.5px] border-border bg-secondary px-4 text-sm font-semibold text-foreground"
              >
                {t("qa.changeType")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bento-pill bento-press min-h-11 cursor-pointer rounded-xl bg-cobalt px-5 text-sm font-bold text-white hover:bg-cobalt/90 disabled:opacity-60"
              >
                {submitting
                  ? t("common.saving")
                  : `${t("qa.saveEntry")} — ${t(activeConfig.labelKey)}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

export function QuickAddSheet() {
  const {
    quickAddOpen,
    setQuickAddOpen,
    quickAddPrefill,
    activeWorkspace,
  } = useWorkspace();

  return (
    <Sheet open={quickAddOpen} onOpenChange={setQuickAddOpen}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[90vh] w-full max-w-xl rounded-t-3xl border-t-[1.5px] border-x-[1.5px] border-border bg-card p-0 shadow-[0_-4px_0px_var(--hf-shadow)] sm:mb-6 sm:rounded-3xl sm:border-[1.5px] sm:shadow-[4px_4px_0px_var(--hf-shadow)]"
      >
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-muted-foreground/30 sm:hidden" />

        {quickAddOpen && activeWorkspace ? (
          <QuickAddPanel
            key={`${activeWorkspace.id}-${quickAddPrefill?.action ?? "menu"}-${quickAddPrefill?.partyId ?? ""}-${quickAddPrefill?.walletId ?? ""}`}
            workspaceId={activeWorkspace.id}
            workspaceName={activeWorkspace.name}
            prefill={quickAddPrefill}
            onClose={() => setQuickAddOpen(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
