import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  assertCanManageTool,
  assertToolOwner,
  isAdmin,
  requireUser,
} from "./lib/auth";
import { CATEGORIES, LIMITS, isCategory, isCondition } from "./lib/constants";

function validateFields(f: { name: string; category: string; condition: string; description: string }) {
  const name = f.name.trim();
  const description = f.description.trim();
  if (!name || name.length > LIMITS.name) throw new Error(`Name is required (max ${LIMITS.name} chars).`);
  if (description.length > LIMITS.description) {
    throw new Error(`Description is too long (max ${LIMITS.description} chars).`);
  }
  if (!isCategory(f.category)) throw new Error(`Category must be one of: ${CATEGORIES.join(", ")}.`);
  if (!isCondition(f.condition)) throw new Error("Invalid condition.");
  return { name, description, category: f.category, condition: f.condition };
}

/** PUBLIC (no auth): minimal fields only — name + category of available tools. */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "available"))
      .order("desc")
      .take(100);
    return tools.map((t) => ({ id: t._id, name: t.name, category: t.category }));
  },
});

/** Signed-in: all tools with availability, optionally filtered by category. */
export const listAll = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, { category }) => {
    const me = await requireUser(ctx);
    const all = await ctx.db.query("tools").order("desc").take(200);
    const tools = category ? all.filter((t) => t.category === category) : all;
    return await Promise.all(
      tools.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          status: t.status,
          ownerName: owner?.name ?? "Unknown",
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: t.ownerId === me._id,
          canRemove: t.ownerId === me._id || isAdmin(me),
        };
      }),
    );
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .take(200);
    return tools.map((t) => ({
      id: t._id,
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      status: t.status,
    }));
  },
});

const toolFields = {
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
};

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const fields = validateFields(args);
    return await ctx.db.insert("tools", {
      ...fields,
      ownerId: me._id,
      status: "available",
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...args }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");
    assertToolOwner(me, tool);
    await ctx.db.patch(toolId, validateFields(args));
  },
});

async function activeLoans(ctx: MutationCtx, toolId: Id<"tools">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  return loans.filter((l) => l.status === "pending" || l.status === "approved");
}

/** Owner or admin. Owners cannot delete while a loan is approved; admins can (loans are cancelled). */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");
    assertCanManageTool(me, tool);
    const active = await activeLoans(ctx, toolId);
    if (!isAdmin(me) && active.some((l) => l.status === "approved")) {
      throw new Error("Tool is currently on loan. Mark it returned first.");
    }
    for (const l of active) await ctx.db.patch(l._id, { status: "cancelled" });
    await ctx.db.delete(toolId);
  },
});
