"use client";

import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { useWorkspace } from "@/components/shell/workspace-context";

interface SprintPlaceholderProps {
  title: string;
  sprintLabel: string;
  summary: string;
  highlights: string[];
}

export function SprintPlaceholder({
  title,
  sprintLabel,
  summary,
  highlights,
}: SprintPlaceholderProps) {
  const { activeWorkspace, openQuickAdd } = useWorkspace();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex rounded-full border border-border bg-amber-soft px-3 py-0.5 text-xs font-bold text-[#141413] dark:text-[#FDE68A]">
            {sprintLabel}
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Active workspace: {activeWorkspace?.name ?? "None selected"}
          </p>
        </div>

        <Link
          href="/"
          className="bento-pill bento-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-4 text-sm font-bold text-foreground hover:bg-secondary"
        >
          <ArrowLeft className="size-4" />
          <span>Back to Home</span>
        </Link>
      </div>

      <section className="bento-card p-6">
        <p className="max-w-2xl text-sm leading-relaxed text-foreground">
          {summary}
        </p>

        <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {highlights.map((item) => (
            <li
              key={item}
              className="rounded-xl border-[1.5px] border-border/20 bg-secondary/60 px-3.5 py-2.5 text-sm font-medium text-foreground"
            >
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-5">
          <button
            type="button"
            onClick={() => openQuickAdd()}
            className="bento-pill bento-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-cobalt px-4 text-sm font-bold text-white hover:bg-cobalt/90"
          >
            <Plus className="size-4" />
            <span>Try Quick Add Drawer</span>
          </button>
        </div>
      </section>
    </div>
  );
}
