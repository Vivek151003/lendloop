import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { daysBetween, notificationEventId, todayUtc, keys } from "./lib/loanRules";

/**
 * Idempotent write: a second call with the same idempotencyKey is a no-op
 * (returns created=false). This makes n8n/Convex retries safe.
 */
export const record = internalMutation({
  args: {
    type: v.union(v.literal("notification"), v.literal("reminder"), v.literal("failure")),
    idempotencyKey: v.string(),
    loanId: v.optional(v.id("loans")),
    status: v.string(),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .first();
    if (existing) return { created: false as const };
    await ctx.db.insert("automationEvents", {
      ...args,
      detail: args.detail?.slice(0, 300),
      createdAt: Date.now(),
    });
    return { created: true as const };
  },
});

/** Minimal payload for the n8n notification webhook. */
export const buildNotificationPayload = internalQuery({
  args: { loanId: v.id("loans"), status: v.string() },
  handler: async (ctx, { loanId, status }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const [tool, borrower, lender] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId),
      ctx.db.get(loan.lenderId),
    ]);
    // New request -> tell the lender. Cancelled by borrower -> tell the lender. Otherwise -> borrower.
    const toLender = status === "pending" || status === "cancelled";
    const recipient = toLender ? lender : borrower;
    if (!tool || !recipient) return null;
    return {
      eventId: notificationEventId(loanId, status),
      type: status === "pending" ? "request.created" : "request.status_changed",
      loanId,
      status,
      toolName: tool.name,
      recipient: { name: recipient.name, contact: recipient.email },
      startDate: loan.startDate,
      endDate: loan.endDate,
    };
  },
});

/** Approved loans past their end date that have not been reminded today. */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const out = [];
    for (const loan of approved) {
      if (loan.endDate >= today) continue;
      const sent = await ctx.db
        .query("automationEvents")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", keys.reminder(loan._id, today)))
        .first();
      if (sent && sent.status === "sent") continue;
      const [tool, borrower] = await Promise.all([ctx.db.get(loan.toolId), ctx.db.get(loan.borrowerId)]);
      if (!tool || !borrower) continue;
      out.push({
        loanId: loan._id,
        toolName: tool.name,
        borrower: { name: borrower.name, contact: borrower.email },
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
      });
    }
    return { date: today, loans: out };
  },
});
