import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";

/**
 * FIRST ADMIN — internal, so it is NOT callable from any client. Run from the
 * Convex CLI/dashboard after the person has signed in once (so their user row exists):
 *   npx convex run admin:bootstrapAdmin '{"email":"you@example.com"}'
 */
export const bootstrapAdmin = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (!user) throw new Error("No user with that email. Sign in to the app once first.");
    await ctx.db.patch(user._id, { role: "admin" });
    return user._id;
  },
});

export const listLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return await Promise.all(
      loans.map(async (l) => {
        const [tool, borrower, lender] = await Promise.all([
          ctx.db.get(l.toolId),
          ctx.db.get(l.borrowerId),
          ctx.db.get(l.lenderId),
        ]);
        return {
          id: l._id,
          toolName: tool?.name ?? "(removed)",
          borrowerName: borrower?.name ?? "Unknown",
          lenderName: lender?.name ?? "Unknown",
          startDate: l.startDate,
          endDate: l.endDate,
          status: l.status,
        };
      }),
    );
  },
});

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(200);
    return users.map((u) => ({ id: u._id, name: u.name, role: u.role, trustedLender: u.trustedLender }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});
