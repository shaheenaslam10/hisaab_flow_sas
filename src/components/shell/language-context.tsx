"use client";

import * as React from "react";
import { useWorkspace } from "@/components/shell/workspace-context";
import {
  normalizeLocale,
  translate,
  type AppLocale,
  type I18nKey,
} from "@/lib/i18n";

const LOCALE_STORAGE_KEY = "hf_locale";
const LOCALE_EVENT = "hf:locale-changed";

interface LanguageContextValue {
  locale: AppLocale;
  isRtl: boolean;
  setLocale: (next: AppLocale) => void;
  toggleLocale: () => void;
  t: (key: I18nKey) => string;
}

const LanguageContext = React.createContext<LanguageContextValue | null>(null);

function applyDocumentLocale(locale: AppLocale): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ur" ? "rtl" : "ltr";
  document.documentElement.classList.toggle("font-urdu", locale === "ur");
}

function subscribeLocaleStore(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === LOCALE_STORAGE_KEY) callback();
  };
  window.addEventListener(LOCALE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LOCALE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientLocaleSnapshot(): AppLocale | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return raw ? normalizeLocale(raw) : null;
}

function getServerLocaleSnapshot(): AppLocale | null {
  return null;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, authStatus } = useWorkspace();
  const [userOverride, setUserOverride] = React.useState<AppLocale | null>(null);
  const storedLocale = React.useSyncExternalStore(
    subscribeLocaleStore,
    getClientLocaleSnapshot,
    getServerLocaleSnapshot
  );

  const locale: AppLocale =
    userOverride ??
    (authStatus === "authenticated" && currentUser?.preferredLocale
      ? normalizeLocale(currentUser.preferredLocale)
      : storedLocale ?? "en");

  React.useEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  const setLocale = React.useCallback(
    (next: AppLocale) => {
      setUserOverride(next);
      applyDocumentLocale(next);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
        window.dispatchEvent(new Event(LOCALE_EVENT));
      }

      if (authStatus === "authenticated") {
        void fetch("/api/v1/auth/profile", {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredLocale: next }),
        }).catch(() => {});
      }
    },
    [authStatus]
  );

  const toggleLocale = React.useCallback(() => {
    setLocale(locale === "en" ? "ur" : "en");
  }, [locale, setLocale]);

  const t = React.useCallback(
    (key: I18nKey) => translate(locale, key),
    [locale]
  );

  const value = React.useMemo<LanguageContextValue>(
    () => ({
      locale,
      isRtl: locale === "ur",
      setLocale,
      toggleLocale,
      t,
    }),
    [locale, setLocale, toggleLocale, t]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = React.useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return ctx;
}
