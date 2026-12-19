"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Globe,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "@/components/shell/app-shell";
import { useLanguage } from "@/components/shell/language-context";
import type { AndroidReleaseMetadata } from "@/lib/releases";
import { formatShortDate } from "@/lib/ledger-types";

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function DownloadHub() {
  const { locale, toggleLocale, t } = useLanguage();
  const [meta, setMeta] = React.useState<AndroidReleaseMetadata | null>(null);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/downloads/android-apk/meta", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { data: null }))
      .then((payload: { data?: AndroidReleaseMetadata | null }) => {
        if (cancelled) return;
        setMeta(payload.data ?? null);
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b-[1.5px] border-border/15 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 w-full max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-lg font-extrabold text-foreground">
              HisaabFlow
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-mint px-3 text-xs font-extrabold text-[#141413]"
            >
              {locale === "en" ? "اردو" : "EN"}
            </button>
            <Link
              href="/"
              className="bento-pill bento-press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" />
              <span>{t("nav.home")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <section className="bento-card space-y-5 bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-mint px-3 py-1 text-xs font-extrabold text-[#141413]">
              <Smartphone className="size-3.5" />
              <span>{t("download.badgeApk")}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border/40 bg-secondary px-3 py-1 text-xs font-bold text-foreground">
              <ShieldCheck className="size-3.5 text-cobalt" />
              <span>{t("download.badgeOfficial")}</span>
            </span>
          </div>

          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              {t("download.title")}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {t("download.subtitle")}
            </p>
          </div>

          {!loaded ? (
            <div className="h-32 animate-pulse rounded-2xl bg-secondary" />
          ) : meta?.available ? (
            <div className="space-y-4 rounded-2xl border-[1.5px] border-border bg-mint/20 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-extrabold text-foreground">
                    {t("download.versionPrefix")}{" "}
                    <span dir="ltr">{meta.version}</span>
                  </p>
                  <p
                    dir="ltr"
                    className="tabular-nums mt-0.5 text-start text-xs font-semibold text-muted-foreground"
                  >
                    {meta.fileName} · {formatFileSize(meta.sizeBytes)}
                    {meta.uploadedAt
                      ? ` · ${t("download.updatedPrefix")} ${formatShortDate(meta.uploadedAt)}`
                      : ""}
                  </p>
                </div>

                <a
                  href={meta.downloadUrl}
                  download
                  className="bento-pill bento-press inline-flex min-h-12 items-center gap-2 rounded-2xl bg-cobalt px-6 font-display text-sm font-extrabold text-white hover:bg-cobalt/90"
                >
                  <Download className="size-4" />
                  <span>{t("download.downloadApkBtn")}</span>
                </a>
              </div>

              {meta.releaseNotes ? (
                <div className="rounded-xl border border-border/30 bg-card px-4 py-3 text-xs leading-relaxed text-foreground">
                  <span className="mb-1 block font-display font-extrabold">
                    {t("download.whatsNew")}
                  </span>
                  {meta.releaseNotes}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border-[1.5px] border-border bg-amber-soft/60 p-5 text-[#141413]">
              <div className="flex items-center gap-2 font-display text-base font-extrabold">
                <Sparkles className="size-5 shrink-0 text-amber-pop" />
                <span>{t("download.comingSoonTitle")}</span>
              </div>
              <p className="text-xs leading-relaxed opacity-90">
                {t("download.comingSoonDesc")}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/login"
              className="bento-pill bento-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-5 font-display text-xs font-extrabold text-foreground hover:bg-secondary"
            >
              <Globe className="size-4 text-cobalt" />
              <span>{t("download.continueWeb")}</span>
            </Link>
            <Link
              href="/register"
              className="bento-pill bento-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-mint px-5 font-display text-xs font-extrabold text-[#141413]"
            >
              <span>{t("download.createFreeAccount")}</span>
            </Link>
          </div>
        </section>

        {/* 3-Step Install Guide */}
        <section className="bento-card space-y-4 bg-card p-6">
          <h2 className="font-display text-lg font-extrabold text-foreground">
            {t("download.guideTitle")}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                step: "1",
                title: t("download.step1Title"),
                desc: t("download.step1Desc"),
              },
              {
                step: "2",
                title: t("download.step2Title"),
                desc: t("download.step2Desc"),
              },
              {
                step: "3",
                title: t("download.step3Title"),
                desc: t("download.step3Desc"),
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border-[1.5px] border-border/30 bg-secondary/45 p-4"
              >
                <span className="inline-flex size-8 items-center justify-center rounded-xl border-[1.5px] border-border bg-mint font-display text-sm font-extrabold text-[#141413]">
                  {item.step}
                </span>
                <h3 className="mt-3 font-display text-sm font-extrabold text-foreground">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <CheckCircle2 className="size-4 shrink-0 text-mint-strong" />
            <span>{t("download.pwaTip")}</span>
          </p>
        </section>
      </main>
    </div>
  );
}
