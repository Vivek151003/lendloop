import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

/** Resolves the signed-in user from the Clerk JWT. Role comes ONLY from the users table. */
export async function getCurrentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (!user) throw new Error("Not authenticated");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  assertAdmin(user);
  return user;
}

export function isAdmin(user: Pick<Doc<"users">, "role">): boolean {
  return user.role === "admin";
}

export function assertAdmin(user: Pick<Doc<"users">, "role">): void {
  if (!isAdmin(user)) throw new Error("Forbidden: admin only");
}

/** Owner or admin may manage a listing. */
export function canManageTool(
  user: Pick<Doc<"users">, "_id" | "role">,
  tool: Pick<Doc<"tools">, "ownerId">,
): boolean {
  return isAdmin(user) || tool.ownerId === user._id;
}

export function assertCanManageTool(
  user: Pick<Doc<"users">, "_id" | "role">,
  tool: Pick<Doc<"tools">, "ownerId">,
): void {
  if (!canManageTool(user, tool)) throw new Error("Forbidden: not your listing");
}

/** Only the owner edits a listing's content (admins can remove, not rewrite). */
export function assertToolOwner(
  user: Pick<Doc<"users">, "_id">,
  tool: Pick<Doc<"tools">, "ownerId">,
): void {
  if (tool.ownerId !== user._id) throw new Error("Forbidden: not your listing");
}

export function isLoanParty(
  user: Pick<Doc<"users">, "_id">,
  loan: Pick<Doc<"loans">, "borrowerId" | "lenderId">,
): boolean {
  return loan.borrowerId === user._id || loan.lenderId === user._id;
}

export function assertLender(
  user: Pick<Doc<"users">, "_id">,
  loan: Pick<Doc<"loans">, "lenderId">,
): void {
  if (loan.lenderId !== user._id) throw new Error("Forbidden: only the tool owner can do this");
}

export function assertBorrower(
  user: Pick<Doc<"users">, "_id">,
  loan: Pick<Doc<"loans">, "borrowerId">,
): void {
  if (loan.borrowerId !== user._id) throw new Error("Forbidden: only the borrower can do this");
}
