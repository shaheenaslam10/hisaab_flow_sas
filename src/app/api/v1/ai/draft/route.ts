import { NextResponse } from "next/server";
import { isAiEnabled } from "@/lib/features";

/**
 * Top-level AI draft endpoint — cleanly disabled when ENABLE_AI !== "true".
 */
export async function POST() {
  if (!isAiEnabled()) {
    return NextResponse.json(
      {
        data: null,
        error: {
          code: "FEATURE_DISABLED",
          message: "AI features are currently disabled.",
        },
        meta: { version: "v1" },
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      data: null,
      error: {
        code: "WORKSPACE_REQUIRED",
        message: "Use /api/v1/workspaces/[id]/ai/draft with an active workspace.",
      },
      meta: { version: "v1" },
    },
    { status: 400 }
  );
}
