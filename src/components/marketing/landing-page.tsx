"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Download,
  Globe,
  HandCoins,
  Layers,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  WifiOff,
} from "lucide-react";
import { BrandMark } from "@/components/shell/app-shell";
import { useLanguage } from "@/components/shell/language-context";

const COPY = {
  en: {
    downloadApp: "Android App",
    signIn: "Sign In",
    startFree: "Start Free",
    eyebrow: "Built for Multi-Owner Shops, Workshops & Families",
    heroTitle: "One Smart Ledger for Your Shop, Partners, Workers & Home",
    heroSub:
      "Track multi-owner cash wallets (Father, Brother, JazzCash), layered furniture & stock costs, daily worker kharcha settlements, WhatsApp khatta slips, and monthly household budgets—online or offline.",
    ctaPrimary: "Create Free Account",
    ctaAndroid: "Download Android APK",
    previewLabel: "Live Neo-Bento Workspace",
    previewCash: "Shop Cash on Hand",
    previewReceive: "To Receive",
    previewPay: "To Pay",
    previewNudge: "Weekly Milk not logged — Confirm Rs. 2,800?",
    featuresHeading: "Everything real businesses & homes actually need",
    featuresSub:
      "Zero accounting jargon. Crisp double-entry accuracy under the hood.",
    features: [
      {
        title: "Multi-Custodian Wallets",
        desc: "Split sales and costs across Father Cash, Brother Cash, Shop Till, and family JazzCash/Bank accounts with live Who Owes Whom math.",
        accent: "bg-mint text-[#141413]",
        icon: "wallet",
      },
      {
        title: "Layered Item Costing & QR Tags",
        desc: "Stack purchase, repair, polish, mirror, and fittings onto every piece—print QR stickers to scan costs & sell in 1 tap.",
        accent: "bg-cobalt text-white",
        icon: "qr",
      },
      {
        title: "Polish & Driver Kharcha Settlements",
        desc: "Workers & rickshaw drivers submit jobs with photos from a restricted mobile portal. Auto-deduct kharcha and settle cleanly.",
        accent: "bg-amber-pop text-[#141413]",
        icon: "kharcha",
      },
      {
        title: "WhatsApp Khatta & PDF Slips",
        desc: "Share itemized party statements, settlement slips, and bilingual morning digests directly on WhatsApp or Print/PDF.",
        accent: "bg-mint text-[#141413]",
        icon: "whatsapp",
      },
      {
        title: "Home Budgets, Pagri & Nudges",
        desc: "Never miss weekly milk, monthly rashan, yearly gandum, shop pagri leases, or 18-month flex/bamboo upkeep.",
        accent: "bg-coral text-white",
        icon: "nudge",
      },
      {
        title: "Offline-First Mobile Speed",
        desc: "Keep logging shop expenses even when godown internet drops. Queued entries auto-sync on reconnect with zero duplicates.",
        accent: "bg-cobalt text-white",
        icon: "offline",
      },
    ],
    platformBadge: "Web + Android App",
    platformTitle: "Use instantly on any browser, or install the Android APK",
    platformSub:
      "One codebase across desktop, mobile browser PWA, and native Android APK. Switch between Main Shop, Godown, Home Expenses, and Personal in a single tap.",
    platformBullets: [
      "Instant PWA install on iOS & Android browsers",
      "Direct signed Android APK download—no Play Store wait",
      "Full English & Urdu (RTL) support built in",
    ],
    footerCopy: "HisaabFlow — Business, Ledger & Home Finance OS",
  },
  ur: {
    downloadApp: "اینڈرائیڈ ایپ",
    signIn: "سائن ان",
    startFree: "مفت شروع کریں",
    eyebrow: "دکانوں، پارٹنرز، کاریگروں اور گھریلو حساب کے لیے",
    heroTitle: "آپ کی دکان، پارٹنرز، کاریگروں اور گھر کا ایک ہی اسمارٹ کھاتہ",
    heroSub:
      "ابو، بھائی، جاز کیش اور دکان کے کیش والٹس، فرنیچر اور اسٹاک کی مکمل لاگت، کاریگروں کا روزانہ خرچہ، واٹس ایپ کھاتہ سلپ اور گھر کے ماہانہ اخراجات ایک ہی جگہ سنبھالیں۔",
    ctaPrimary: "مفت اکاؤنٹ بنائیں",
    ctaAndroid: "اینڈرائیڈ APK ڈاؤن لوڈ کریں",
    previewLabel: "لائیو ورک اسپیس جھلک",
    previewCash: "دستیاب کیش بیلنس",
    previewReceive: "وصولی بقایا",
    previewPay: "ادائیگی بقایا",
    previewNudge: "ہفتہ وار دودھ درج نہیں ہوا — Rs. 2,800 کنفرم کریں؟",
    featuresHeading: "کاروبار اور گھر کے اصل مسائل کا آسان حل",
    featuresSub: "پیچیدہ اکاؤنٹنگ کے بغیر بالکل درست ڈبل انٹری حساب۔",
    features: [
      {
        title: "ملٹی والٹ اور کسٹوڈین حساب",
        desc: "ابو کیش، بھائی کیش، دکان کا گلہ اور جاز کیش/بینک میں تقسیم شدہ ادائیگی اور وصولی کا فوری ریکارڈ۔",
        accent: "bg-mint text-[#141413]",
        icon: "wallet",
      },
      {
        title: "ہر آئٹم کی لاگت اور QR اسٹیکر",
        desc: "خریداری، مرمت، پالش، شیشہ اور فٹنگ کا الگ حساب رکھیں اور QR اسٹیکر اسکین کر کے منافع دیکھیں۔",
        accent: "bg-cobalt text-white",
        icon: "qr",
      },
      {
        title: "کاریگر و ڈرائیور خرچہ اور حساب",
        desc: "پالش ٹیم اور رکشہ ڈرائیور تصویر کے ساتھ کام درج کریں، روزانہ خرچہ کٹ کر خالص ادائیگی خود نکل آئے۔",
        accent: "bg-amber-pop text-[#141413]",
        icon: "kharcha",
      },
      {
        title: "واٹس ایپ کھاتہ اور PDF سلپ",
        desc: "پارٹی کھاتہ اسٹیٹمنٹ، سیٹلمنٹ سلپ اور صبح کی رپورٹ ایک کلک میں واٹس ایپ یا PDF پر شیئر کریں۔",
        accent: "bg-mint text-[#141413]",
        icon: "whatsapp",
      },
      {
        title: "گھریلو بجٹ، پگڑی اور یاد دہانیاں",
        desc: "ہفتہ وار دودھ، ماہانہ راشن، سالانہ گندم، دکان کرایہ/پگڑی اور مرمت کی بروقت یاد دہانی۔",
        accent: "bg-coral text-white",
        icon: "nudge",
      },
      {
        title: "آف لائن اسپیڈ اور اردو سپورٹ",
        desc: "گودام میں انٹرنیٹ نہ ہو تب بھی انٹری محفوظ ہو جائے اور نیٹ آتے ہی خودکار سنک ہو جائے۔",
        accent: "bg-cobalt text-white",
        icon: "offline",
      },
    ],
    platformBadge: "ویب + اینڈرائیڈ ایپ",
    platformTitle: "براؤزر پر فوراً استعمال کریں یا اینڈرائیڈ APK انسٹال کریں",
    platformSub:
      "دکان، گودام، گھر کے اخراجات اور ذاتی حساب—سب ایک ہی لاگ ان میں، موبائل اور کمپیوٹر دونوں پر۔",
    platformBullets: [
      "کسی بھی موبائل یا کمپیوٹر براؤزر پر فوری استعمال",
      "براہِ راست اینڈرائیڈ APK ڈاؤن لوڈ اور انسٹال",
      "مکمل اردو (RTL) اور انگلش زبان کی سہولت",
    ],
    footerCopy: "HisaabFlow — کاروبار، کھاتہ اور گھریلو فنانس سسٹم",
  },
} as const;

function FeatureIcon({ kind }: { kind: string }) {
  switch (kind) {
    case "wallet":
      return <Wallet className="size-5" />;
    case "qr":
      return <QrCode className="size-5" />;
    case "kharcha":
      return <HandCoins className="size-5" />;
    case "whatsapp":
      return <MessageCircle className="size-5" />;
    case "nudge":
      return <BellRing className="size-5" />;
    default:
      return <WifiOff className="size-5" />;
  }
}

export function LandingPage() {
  const { locale, toggleLocale } = useLanguage();
  const c = COPY[locale];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-background text-foreground">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b-[1.5px] border-border/15 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <BrandMark />
            <div className="hidden xs:block sm:block">
              <span className="block font-display text-lg font-extrabold tracking-tight text-foreground">
                HisaabFlow
              </span>
              <span className="block text-[11px] font-semibold text-muted-foreground">
                Business & Home OS
              </span>
            </div>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="flex shrink-0 items-center gap-1.5 sm:gap-2.5"
          >
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={
                locale === "en" ? "Switch to Urdu" : "Switch to English"
              }
              className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-mint px-3 text-xs font-extrabold text-[#141413]"
            >
              {locale === "en" ? "اردو" : "EN"}
            </button>

            <Link
              href="/download"
              className="bento-pill bento-press hidden min-h-11 items-center gap-1.5 rounded-xl bg-card px-3.5 text-xs font-bold text-foreground hover:bg-secondary md:inline-flex"
            >
              <Download className="size-4 text-cobalt" />
              <span>{c.downloadApp}</span>
            </Link>

            <Link
              href="/login"
              className="bento-pill bento-press inline-flex min-h-11 items-center justify-center rounded-xl bg-card px-3 text-xs font-bold text-foreground hover:bg-secondary sm:px-4"
            >
              {c.signIn}
            </Link>

            <Link
              href="/register"
              className="bento-pill bento-press inline-flex min-h-11 items-center justify-center rounded-xl bg-cobalt px-3.5 font-display text-xs font-extrabold text-white hover:bg-cobalt/90 sm:px-4"
            >
              {c.startFree}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl space-y-16 px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
        {/* Hero Section */}
        <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-border bg-amber-soft px-3.5 py-1 text-xs font-extrabold text-[#141413]">
              <Layers className="size-3.5 text-amber-pop" />
              <span>{c.eyebrow}</span>
            </span>

            <h1 className="font-display text-3xl leading-[1.12] font-extrabold tracking-tight text-foreground sm:text-5xl">
              {c.heroTitle}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {c.heroSub}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/register"
                className="bento-pill bento-press inline-flex min-h-12 items-center gap-2 rounded-2xl bg-cobalt px-6 font-display text-sm font-extrabold text-white hover:bg-cobalt/90"
              >
                <span>{c.ctaPrimary}</span>
                <ArrowRight className="size-4" />
              </Link>

              <Link
                href="/download"
                className="bento-pill bento-press inline-flex min-h-12 items-center gap-2 rounded-2xl bg-mint px-5 font-display text-sm font-extrabold text-[#141413]"
              >
                <Smartphone className="size-4" />
                <span>{c.ctaAndroid}</span>
              </Link>
            </div>
          </div>

          {/* Tactile Neo-Bento Live Snapshot Preview */}
          <div className="lg:col-span-5">
            <div className="bento-card space-y-4 bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-border bg-secondary px-3 py-0.5 text-[11px] font-extrabold text-foreground">
                  {c.previewLabel}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-mint px-2.5 py-0.5 text-[11px] font-extrabold text-[#141413]">
                  <ShieldCheck className="size-3.5" />
                  <span>Double-Entry</span>
                </span>
              </div>

              <div className="rounded-2xl border-[1.5px] border-border bg-mint p-4 text-[#141413]">
                <p className="text-xs font-bold opacity-80">{c.previewCash}</p>
                <p className="tabular-nums mt-1 font-display text-3xl font-extrabold">
                  Rs. 142,500
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                  <span className="rounded-full border border-[#141413] bg-white px-2.5 py-0.5">
                    Father Cash · Rs. 64k
                  </span>
                  <span className="rounded-full border border-[#141413] bg-white px-2.5 py-0.5">
                    Brother · Rs. 55.5k
                  </span>
                  <span className="rounded-full border border-[#141413] bg-white px-2.5 py-0.5">
                    Shop Till · Rs. 23k
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border-[1.5px] border-border bg-mint/25 p-3">
                  <p className="text-[11px] font-bold text-mint-strong">
                    {c.previewReceive}
                  </p>
                  <p className="tabular-nums mt-1 font-display text-xl font-extrabold text-foreground">
                    Rs. 22,000
                  </p>
                </div>
                <div className="rounded-2xl border-[1.5px] border-border bg-coral/15 p-3">
                  <p className="text-[11px] font-bold text-coral-strong dark:text-coral">
                    {c.previewPay}
                  </p>
                  <p className="tabular-nums mt-1 font-display text-xl font-extrabold text-foreground">
                    Rs. 45,700
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-2xl border-[1.5px] border-border bg-amber-soft/70 px-3.5 py-2.5 text-[#141413]">
                <span className="text-xs font-bold">{c.previewNudge}</span>
                <span className="shrink-0 rounded-lg border border-[#141413] bg-[#B4F461] px-2.5 py-1 text-[11px] font-extrabold">
                  1-Tap
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 6-Card Bento Feature Grid */}
        <section className="space-y-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {c.featuresHeading}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">
              {c.featuresSub}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {c.features.map((feat) => (
              <article
                key={feat.title}
                className="bento-card flex flex-col justify-between bg-card p-5"
              >
                <div>
                  <span
                    className={`inline-flex size-11 items-center justify-center rounded-xl border-[1.5px] border-border shadow-[2px_2px_0px_var(--hf-shadow)] ${feat.accent}`}
                  >
                    <FeatureIcon kind={feat.icon} />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-extrabold text-foreground">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {feat.desc}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Web + Android Section */}
        <section className="bento-card bg-card p-6 sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-cobalt px-3 py-1 text-xs font-extrabold text-white">
                <Globe className="size-3.5" />
                <span>{c.platformBadge}</span>
              </span>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                {c.platformTitle}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {c.platformSub}
              </p>
              <ul className="space-y-2 pt-1">
                {c.platformBullets.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-sm font-semibold text-foreground"
                  >
                    <CheckCircle2 className="size-4 shrink-0 text-mint-strong" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:flex-col">
              <Link
                href="/download"
                className="bento-pill bento-press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-cobalt px-5 font-display text-sm font-extrabold text-white hover:bg-cobalt/90"
              >
                <Download className="size-4" />
                <span>{c.ctaAndroid}</span>
              </Link>
              <Link
                href="/register"
                className="bento-pill bento-press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-mint px-5 font-display text-sm font-extrabold text-[#141413]"
              >
                <span>{c.ctaPrimary}</span>
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t-[1.5px] border-border/15 bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p className="font-semibold text-foreground">{c.footerCopy}</p>
          <div className="flex flex-wrap items-center gap-4 font-bold">
            <Link href="/register" className="hover:text-cobalt">
              {c.startFree}
            </Link>
            <Link href="/login" className="hover:text-cobalt">
              {c.signIn}
            </Link>
            <Link href="/download" className="hover:text-cobalt">
              {c.downloadApp}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
