/**
 * Feature flags for HisaabFlow.
 * AI drafting/OCR/voice-AI features are disabled by default so the SaaS runs in
 * clean zero-AI mode without requiring GEMINI_API_KEY, while preserving code &
 * DB columns intact for future activation.
 */
export function isAiEnabled(env?: Record<string, string | undefined>): boolean {
  if (env) {
    return env.ENABLE_AI === "true" || env.NEXT_PUBLIC_ENABLE_AI === "true";
  }
  return (
    process.env.ENABLE_AI === "true" ||
    process.env.NEXT_PUBLIC_ENABLE_AI === "true"
  );
}
