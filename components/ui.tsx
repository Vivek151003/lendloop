"use client";

import { useState } from "react";

export function Chip({ children, tone }: { children: React.ReactNode; tone?: "ok" | "warn" | "bad" }) {
  return <span className={`chip ${tone ?? ""}`}>{children}</span>;
}

export function timeAgo(ts: number, now: number = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

type Activity = { type: "notification" | "reminder" | "failure"; status: string; at: number };

export function ActivityLine({ events }: { events: Activity[] }) {
  if (events.length === 0) return null;
  const label = (e: Activity) =>
    e.type === "reminder"
      ? `Reminder ${e.status}`
      : e.type === "notification"
        ? `Notification ${e.status}`
        : "Automation failed";
  return (
    <ul className="acts">
      {events.map((e, i) => (
        <li key={i} data-bad={e.type === "failure" || e.status === "failed" ? "1" : undefined}>
          {label(e)} {timeAgo(e.at)}
        </li>
      ))}
    </ul>
  );
}

/** "8 Dec" from YYYY-MM-DD (UTC, so the date never shifts with the viewer's timezone). */
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
}

export function dayCount(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}

export function EmptyBlock({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="emptyblock">
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

/** Runs an async action, surfacing server errors (thrown by Convex) inline. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setError(msg.replace(/^.*Uncaught Error:\s*/s, "").split("\n")[0]);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, error, busy };
}

export function statusTone(status: string): "ok" | "warn" | "bad" | undefined {
  if (status === "approved" || status === "available" || status === "returned") return "ok";
  if (status === "pending" || status === "on_loan") return "warn";
  if (status === "declined" || status === "cancelled") return "bad";
  return undefined;
}
