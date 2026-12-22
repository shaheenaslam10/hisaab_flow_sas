import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isEmbedded, platformSession } from "@/lib/platform-auth";
import { PlatformControls } from "@/components/admin/platform-controls";

export const instant = false;
export const metadata = { title: "Platform sign in | HisaabFlow", robots: {index: false} };

export default async function AdminLogin() {
  await connection();
  const h = await headers();
  if (isEmbedded(h)) redirect("/login");
  if (await platformSession(h)) redirect("/admin");
  return <main className="grid min-h-dvh place-items-center bg-[#181b19] p-5">
    <section className="w-full max-w-md rounded-3xl bg-[#faf8f4] p-7 text-[#141413] sm:p-10">
      <div className="flex items-center gap-3 border-b border-black/20 pb-6">
        <span aria-hidden className="size-10 bg-[url('/icon.svg')] bg-contain"/>
        <span className="font-display text-xl font-extrabold">HisaabFlow</span>
        <span className="ml-auto rounded-md bg-[#b4f461] px-2 py-1 text-xs font-bold">Platform</span>
      </div>
      <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Administrator sign in</h1>
      <p className="mb-6 mt-2 text-sm text-black/65">Use your platform email and password.</p>
      <PlatformControls />
      <a className="mt-7 block text-center text-sm font-semibold underline underline-offset-4" href="/login">Go to client sign in</a>
    </section>
  </main>;
}
