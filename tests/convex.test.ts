/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/!(*.*.*)*.*s");

async function setup() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity({ subject: "c_alice", name: "Alice", email: "alice@example.com" });
  const bob = t.withIdentity({ subject: "c_bob", name: "Bob", email: "bob@example.com" });
  const root = t.withIdentity({ subject: "c_root", name: "Root", email: "root@example.com" });
  await alice.mutation(api.users.syncMe, {});
  await bob.mutation(api.users.syncMe, {});
  await root.mutation(api.users.syncMe, {});
  await t.mutation(internal.admin.bootstrapAdmin, { email: "root@example.com" });
  return { t, alice, bob, root };
}

const tool = { name: "Drill", category: "Power tools", condition: "Good", description: "18V" };
const future = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

describe("users", () => {
  it("syncMe always creates role=user; admin only via internal bootstrap", async () => {
    const { alice, root } = await setup();
    expect((await alice.query(api.users.me, {}))?.role).toBe("user");
    expect((await root.query(api.users.me, {}))?.role).toBe("admin");
  });
});

describe("tools", () => {
  it("public list exposes only id/name/category", async () => {
    const { t, alice } = await setup();
    await alice.mutation(api.tools.create, tool);
    const list = await t.query(api.tools.listPublic, {});
    expect(list).toHaveLength(1);
    expect(Object.keys(list[0]).sort()).toEqual(["category", "id", "name"]);
  });

  it("non-owner cannot edit/delete; admin can remove; non-admin cannot read admin data", async () => {
    const { t, alice, bob, root } = await setup();
    const toolId = await alice.mutation(api.tools.create, tool);
    await expect(bob.mutation(api.tools.update, { toolId, ...tool, name: "x" })).rejects.toThrow(/Forbidden/);
    await expect(bob.mutation(api.tools.remove, { toolId })).rejects.toThrow(/Forbidden/);
    await expect(bob.query(api.admin.listLoans, {})).rejects.toThrow(/admin only/);
    await expect(t.query(api.tools.listAll, {})).rejects.toThrow(/Not authenticated/);
    await root.mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
  });

  it("rejects an unknown category", async () => {
    const { alice } = await setup();
    await expect(alice.mutation(api.tools.create, { ...tool, category: "Weapons" })).rejects.toThrow(/Category/);
  });
});

describe("loans", () => {
  it("cannot borrow own tool, invalid ranges, or overlapping approved loans", async () => {
    const { alice, bob, root } = await setup();
    const toolId = await alice.mutation(api.tools.create, tool);
    const range = { toolId, startDate: future(2), endDate: future(5) };
    await expect(alice.mutation(api.loans.request, range)).rejects.toThrow(/own tool/);
    await expect(bob.mutation(api.loans.request, { ...range, endDate: future(1) })).rejects.toThrow(/End date/);
    await expect(bob.mutation(api.loans.request, { ...range, startDate: "2000-01-01" })).rejects.toThrow(/past/);

    const loanId = await bob.mutation(api.loans.request, range);
    // only the lender can respond
    await expect(bob.mutation(api.loans.respond, { loanId, decision: "approved" })).rejects.toThrow(/Forbidden/);
    await expect(root.mutation(api.loans.respond, { loanId, decision: "approved" })).rejects.toThrow(/Forbidden/);
    await alice.mutation(api.loans.respond, { loanId, decision: "approved" });

    await expect(
      root.mutation(api.loans.request, { toolId, startDate: future(4), endDate: future(8) }),
    ).rejects.toThrow(/overlap/);
    // non-overlapping is fine
    await root.mutation(api.loans.request, { toolId, startDate: future(6), endDate: future(8) });

    // borrower/lender isolation in views
    expect(await bob.query(api.loans.myRequests, {})).toHaveLength(1);
    expect(await alice.query(api.loans.incoming, {})).toHaveLength(2);
    expect(await bob.query(api.loans.incoming, {})).toHaveLength(0);

    // return frees the tool
    await expect(bob.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/Forbidden/);
    await alice.mutation(api.loans.markReturned, { loanId });
    const mine = await alice.query(api.tools.myListings, {});
    expect(mine[0].status).toBe("available");
  });
});

describe("automation events (idempotency)", () => {
  it("record() with the same key twice creates exactly one row", async () => {
    const { t, alice, bob } = await setup();
    const toolId = await alice.mutation(api.tools.create, tool);
    const loanId = await bob.mutation(api.loans.request, { toolId, startDate: future(1), endDate: future(2) });
    const args = { type: "reminder" as const, idempotencyKey: `reminder:${loanId}:2026-12-08`, loanId, status: "sent" };
    const first = await t.mutation(internal.events.record, args);
    const second = await t.mutation(internal.events.record, args);
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    const rows = await t.run(async (ctx) =>
      ctx.db.query("automationEvents").withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey)).collect(),
    );
    expect(rows).toHaveLength(1);
  });

  it("overdue query returns only approved past-due loans and skips already-reminded ones", async () => {
    const { t, alice, bob } = await setup();
    const toolId = await alice.mutation(api.tools.create, tool);
    const past = await t.run(async (ctx) => {
      const users = await ctx.db.query("users").collect();
      const a = users.find((u) => u.name === "Alice")!;
      const b = users.find((u) => u.name === "Bob")!;
      const mk = (status: "approved" | "pending") =>
        ctx.db.insert("loans", {
          toolId, borrowerId: b._id, lenderId: a._id, startDate: "2020-01-01", endDate: "2020-01-05",
          status, createdAt: 1,
        });
      await mk("pending");
      return await mk("approved");
    });
    void bob;
    const res = await t.query(internal.events.overdueLoans, {});
    expect(res.loans).toHaveLength(1);
    expect(res.loans[0].loanId).toBe(past);
    expect(Object.keys(res.loans[0].borrower).sort()).toEqual(["contact", "name"]);
    await t.mutation(internal.events.record, {
      type: "reminder", idempotencyKey: `reminder:${past}:${res.date}`, loanId: past, status: "sent",
    });
    expect((await t.query(internal.events.overdueLoans, {})).loans).toHaveLength(0);
  });
});
