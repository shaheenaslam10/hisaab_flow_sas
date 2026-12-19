import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  Noto_Sans_Arabic,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";
import { WorkspaceProvider } from "@/components/shell/workspace-context";
import { LanguageProvider } from "@/components/shell/language-context";
import { AppShell } from "@/components/shell/app-shell";

const bricolageGrotesque = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoSansArabic = Noto_Sans_Arabic({
  variable: "--font-urdu",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "HisaabFlow — Business, Ledger & Home Finance",
  description:
    "Multi-tenant workspace ledger for custodian wallets, inventory costing, labor settlements, and household budgets.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${bricolageGrotesque.variable} ${plusJakartaSans.variable} ${notoSansArabic.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full font-sans antialiased">
        <WorkspaceProvider>
          <LanguageProvider>
            <AppShell>{children}</AppShell>
          </LanguageProvider>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
