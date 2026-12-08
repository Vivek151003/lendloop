import { mutation, query } from "./_generated/server";
import { getCurrentUser } from "./lib/auth";

/**
 * First-login sync from the Clerk identity. Creates the row with role "user"
 * (the client cannot choose a role) and refreshes name/email on later calls.
 * Admins are only ever created via `admin:bootstrapAdmin` (internal, CLI only).
 */
export const syncMe = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const name = (identity.name ?? identity.nickname ?? "Neighbor").slice(0, 80);
    const email = (identity.email ?? "").slice(0, 200);
    const existing = await getCurrentUser(ctx);
    if (existing) {
      if (existing.name !== name || existing.email !== email) {
        await ctx.db.patch(existing._id, { name, email });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      role: "user",
      name,
      email,
      trustedLender: false,
    });
  },
});

/** Own profile only (never includes anyone else's email). */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return {
      id: user._id,
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

