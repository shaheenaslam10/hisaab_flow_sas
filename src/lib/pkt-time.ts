/**
 * Pure Pakistan Standard Time (PKT = UTC+5, no DST) date boundary helpers.
 * Ensures budgets, due/overdue schedule badges, and YYYY-MM-DD report ranges
 * align with Pakistani midnight instead of UTC server midnight.
 */
export const PKT_OFFSET_MINUTES = 300; // UTC+5
export const PKT_OFFSET_MS = PKT_OFFSET_MINUTES * 60 * 1000;

/**
 * Returns the [start, end) UTC Date instants for the PKT calendar month
 * containing `refDate` (or the explicitly requested `YYYY-MM` string).
 * Example: "2027-01" -> [2026-12-31T19:00:00.000Z, 2027-01-31T19:00:00.000Z)
 */
export function getPktMonthWindow(
  refDate: Date = new Date(),
  monthParam?: string | null
): { start: Date; end: Date; monthKey: string } {
  let year: number;
  let monthIndex: number; // 0-11

  const match = monthParam?.trim().match(/^(\d{4})-(\d{2})$/);
  if (match) {
    const parsedYear = Number(match[1]);
    const parsedMonth = Number(match[2]);
    if (parsedMonth >= 1 && parsedMonth <= 12) {
      year = parsedYear;
      monthIndex = parsedMonth - 1;
    } else {
      const shifted = new Date(refDate.getTime() + PKT_OFFSET_MS);
      year = shifted.getUTCFullYear();
      monthIndex = shifted.getUTCMonth();
    }
  } else {
    const shifted = new Date(refDate.getTime() + PKT_OFFSET_MS);
    year = shifted.getUTCFullYear();
    monthIndex = shifted.getUTCMonth();
  }

  const startUtcMs = Date.UTC(year, monthIndex, 1, 0, 0, 0, 0) - PKT_OFFSET_MS;
  const endUtcMs = Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0) - PKT_OFFSET_MS;
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;

  return {
    start: new Date(startUtcMs),
    end: new Date(endUtcMs),
    monthKey,
  };
}

/**
 * Returns the UTC Date instant corresponding to 00:00:00.000 PKT on `refDate`'s PKT calendar day.
 */
export function getPktStartOfDay(refDate: Date = new Date()): Date {
  const shifted = new Date(refDate.getTime() + PKT_OFFSET_MS);
  const pktMidnightUtcMs =
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
      0,
      0,
      0,
      0
    ) - PKT_OFFSET_MS;
  return new Date(pktMidnightUtcMs);
}

/**
 * Parses a YYYY-MM-DD date string using PKT (+05:00) start/end-of-day,
 * or parses a full ISO datetime string directly.
 */
export function parsePktDateRangeParam(
  raw: string | null | undefined,
  endOfDay = false
): Date | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDay ? "T23:59:59.999+05:00" : "T00:00:00.000+05:00";
    const parsed = new Date(`${trimmed}${suffix}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a Date or ISO timestamp as YYYY-MM-DD in PKT (UTC+5).
 */
export function formatPktDateIso(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return typeof input === "string" ? input.slice(0, 10) : "";
  const shifted = new Date(date.getTime() + PKT_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Deterministic PKT (UTC+5) "DD Mon YYYY" formatter (independent of OS/ICU timezone).
 */
export function formatPktDateCompact(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return typeof input === "string" ? input : "";
  const shifted = new Date(date.getTime() + PKT_OFFSET_MS);
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const mon = SHORT_MONTHS[shifted.getUTCMonth()];
  const year = shifted.getUTCFullYear();
  return `${day} ${mon} ${year}`;
}
