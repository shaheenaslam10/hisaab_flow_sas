import { NextResponse } from "next/server";
import { ZodError } from "zod";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

export interface ApiEnvelope<T> {
  data: T | null;
  error: ApiErrorBody | null;
  meta: Record<string, unknown>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function apiSuccess<T>(
  data: T,
  meta: Record<string, unknown> = {},
  status = 200
): NextResponse<ApiEnvelope<T>> {
  return NextResponse.json(
    {
      data,
      error: null,
      meta: { version: "v1", ...meta },
    },
    { status }
  );
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, string[]>
): NextResponse<ApiEnvelope<null>> {
  return NextResponse.json(
    {
      data: null,
      error: details ? { code, message, details } : { code, message },
      meta: { version: "v1" },
    },
    { status }
  );
}

export function handleApiError(error: unknown): NextResponse<ApiEnvelope<null>> {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_")
  ) {
    throw error;
  }

  if (error instanceof ApiError) {
    return apiError(error.status, error.code, error.message, error.details);
  }

  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }
    const firstMessage = error.issues[0]?.message ?? "Validation failed";
    return apiError(400, "VALIDATION_ERROR", firstMessage, fieldErrors);
  }

  if (
    error instanceof SyntaxError &&
    error.message.toLowerCase().includes("json")
  ) {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  console.error("[API_ERROR]", error);
  return apiError(500, "INTERNAL_ERROR", "An unexpected error occurred");
}
