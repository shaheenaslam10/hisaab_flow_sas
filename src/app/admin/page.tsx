import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { platformSession } from "@/lib/platform-auth";
import { AdminConsole } from "@/components/admin/admin-console";
import { PlatformControls } from "@/components/admin/platform-controls";

export const instant = false;

export default async function AdminPage() {
  await connection();
  const session = await platformSession(await headers());
  if (!session) redirect("/admin/login");
  return <main className="mx-auto max-w-7xl space-y-7 px-4 py-6 sm:px-8">
    <PlatformControls email={session.admin.email} />
    <AdminConsole />
  </main>;
}
