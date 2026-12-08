/** Pure loan/date rules (no Convex imports) so they are unit-testable. */

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function todayUtc(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function isRealDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Returns an error message, or null when the range is valid. Dates are YYYY-MM-DD. */
export function validateDateRange(start: string, end: string, today: string): string | null {
  if (!isRealDate(start) || !isRealDate(end)) return "Dates must be valid (YYYY-MM-DD).";
  if (start < today) return "Start date cannot be in the past.";
  if (end < start) return "End date must be on or after the start date.";
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  if (days > 90) return "Loans are limited to 90 days.";
  return null;
}

/** Inclusive range overlap. */
export function rangesOverlap(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

export type LoanLike = {
  _id?: string;
  status: "pending" | "approved" | "declined" | "returned" | "cancelled";
  startDate: string;
  endDate: string;
};

/** First approved (not returned) loan that collides with the range, if any. */
export function findConflict<T extends LoanLike>(
  existing: T[],
  range: { startDate: string; endDate: string },
  ignoreId?: string,
): T | undefined {
  return existing.find(
    (l) => l.status === "approved" && l._id !== ignoreId && rangesOverlap(l, range),
  );
}

export function isOverdue(loan: LoanLike, today: string): boolean {
  return loan.status === "approved" && loan.endDate < today;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** Server-controlled idempotency keys. */
export const keys = {
  notification: (eventId: string) => `notification:${eventId}`,
  reminder: (loanId: string, date: string) => `reminder:${loanId}:${date}`,
  failure: (executionId: string) => `failure:${executionId}`,
  notificationFailure: (eventId: string) => `notification-failed:${eventId}`,
};

export function notificationEventId(loanId: string, status: string): string {
  return `${loanId}:${status}`;
}
