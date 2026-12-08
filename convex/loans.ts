import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { assertBorrower, assertLender, requireUser } from "./lib/auth";
import { findConflict, todayUtc, validateDateRange } from "./lib/loanRules";

async function notify(ctx: MutationCtx, loanId: Id<"loans">, status: Doc<"loans">["status"]) {
  // Scheduled (not awaited) so the mutation never blocks on / fails because of n8n.
  await ctx.scheduler.runAfter(0, internal.automation.sendNotification, { loanId, status });
}

async function toolLoans(ctx: QueryCtx | MutationCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId === me._id) throw new Error("You cannot borrow your own tool.");
    const rangeError = validateDateRange(startDate, endDate, todayUtc());
    if (rangeError) throw new Error(rangeError);
    if (findConflict(await toolLoans(ctx, toolId), { startDate, endDate })) {
      throw new Error("Those dates overlap an approved loan for this tool.");
    }
    const loanId = await ctx.db.insert("loans", {
      toolId,
      borrowerId: me._id,
      lenderId: tool.ownerId,
      startDate,
      endDate,
      status: "pending",
      createdAt: Date.now(),
    });
    await notify(ctx, loanId, "pending");
    return loanId;
  },
});

/** Lender only: approve or decline a pending request. */
export const respond = mutation({
  args: { loanId: v.id("loans"), decision: v.union(v.literal("approved"), v.literal("declined")) },
  handler: async (ctx, { loanId, decision }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Request not found");
    assertLender(me, loan);
    if (loan.status !== "pending") throw new Error("Only pending requests can be answered.");
    if (decision === "approved") {
      if (findConflict(await toolLoans(ctx, loan.toolId), loan, loan._id)) {
        throw new Error("Those dates now overlap another approved loan.");
      }
      await ctx.db.patch(loan.toolId, { status: "on_loan" });
    }
    await ctx.db.patch(loanId, { status: decision });
    await notify(ctx, loanId, decision);
  },
});

/** Borrower only: withdraw a pending request. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Request not found");
    assertBorrower(me, loan);
    if (loan.status !== "pending") throw new Error("Only pending requests can be cancelled.");
    await ctx.db.patch(loanId, { status: "cancelled" });
    await notify(ctx, loanId, "cancelled");
  },
});

/** Lender only: the tool is back. */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Request not found");
    assertLender(me, loan);
    if (loan.status !== "approved") throw new Error("Only approved loans can be marked returned.");
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    const others = (await toolLoans(ctx, loan.toolId)).filter(
      (l) => l._id !== loanId && l.status === "approved",
    );
    if (others.length === 0) await ctx.db.patch(loan.toolId, { status: "available" });
    await notify(ctx, loanId, "returned");
  },
});

/** Recent automation activity shown on each loan ("Reminder sent 2 days ago"). */
async function activity(ctx: QueryCtx, loanId: Id<"loans">) {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .order("desc")
    .take(3);
  return events.map((e) => ({ type: e.type, status: e.status, at: e.createdAt }));
}

async function view(ctx: QueryCtx, loan: Doc<"loans">, counterpartyId: Id<"users">) {
  const [tool, other] = await Promise.all([ctx.db.get(loan.toolId), ctx.db.get(counterpartyId)]);
  return {
    id: loan._id,
    toolName: tool?.name ?? "(removed)",
    counterpartyName: other?.name ?? "Unknown",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "approved" && loan.endDate < todayUtc(),
    activity: await activity(ctx, loan._id),
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .take(100);
    return await Promise.all(loans.map((l) => view(ctx, l, l.lenderId)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", me._id))
      .order("desc")
      .take(100);
    return await Promise.all(loans.map((l) => view(ctx, l, l.borrowerId)));
  },
});

