"use client";

import { useState, type FormEvent } from "react";

export function PlatformControls({ email }: {email?: string}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [editing,setEditing] = useState(false);

  async function submit(method: "DELETE" | "PATCH" | "POST", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = event ? Object.fromEntries(new FormData(event.currentTarget)) : undefined;
      const response = await fetch("/api/v1/admin/session", {
        method, headers: {"content-type":"application/json"}, body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error((await response.json()).error?.message ?? "Please try again.");
      window.location.replace(method === "POST" ? "/admin" : "/admin/login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setBusy(false);
    }
  }

  const field = "mt-1 block w-full rounded-xl border border-current/30 bg-transparent px-4 py-3 text-base font-normal";
  return <div>
    {email && <header className="flex flex-wrap items-center gap-4 border-b border-current/20 pb-4 text-sm">
      <strong className="mr-auto break-all">{email}</strong>
      <button className="font-semibold underline" onClick={() => setEditing(!editing)}>{editing ? "Cancel" : "Change platform password"}</button>
      <button className="rounded-lg border px-4 py-2 font-bold" disabled={busy} onClick={() => submit("DELETE")}>Sign out</button>
    </header>}
    {(!email || editing) && <form className="mt-5 max-w-md space-y-4 text-sm font-semibold" onSubmit={event => submit(email ? "PATCH" : "POST", event)}>
      {!email && <label className="block">Email<input className={field} type="email" name="email" autoComplete="username" required /></label>}
      <label className="block">{email ? "Current platform password" : "Password"}
        <input className={field} type="password" name={email ? "currentPassword" : "password"} autoComplete="current-password" required maxLength={128} />
      </label>
      {email && <label className="block">New password (14 characters minimum)<input className={field} type="password" name="newPassword" autoComplete="new-password" required minLength={14} maxLength={128} /></label>}
      <button className="w-full rounded-xl bg-[#3651e8] px-4 py-3 text-base font-bold text-white disabled:opacity-60" disabled={busy}>{busy ? "Please wait…" : email ? "Save and sign out of all admin sessions" : "Sign in"}</button>
    </form>}
    {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
  </div>;
}
