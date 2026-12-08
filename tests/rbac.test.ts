import { describe, expect, it } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import {
  assertAdmin,
  assertBorrower,
  assertCanManageTool,
  assertLender,
  assertToolOwner,
  canManageTool,
  getCurrentUser,
  isLoanParty,
  requireAdmin,
  requireUser,
} from "../convex/lib/auth";
import type { QueryCtx } from "../convex/_generated/server";

const id = <T extends string>(s: string) => s as Id<T & "users">;
const alice = { _id: id("alice"), role: "user" as const };
const bob = { _id: id("bob"), role: "user" as const };
const root = { _id: id("root"), role: "admin" as const };

/** Minimal fake ctx: one identity + a users table. */
function fakeCtx(subject: string | null, users: Array<{ clerkId: string; role: "admin" | "user" }>) {
  return {
    auth: { getUserIdentity: async () => (subject ? { subject } : null) },
    db: {
      query: () => ({
        withIndex: (_n: string, f: (q: { eq: (k: string, v: string) => string }) => string) => {
          const wanted = f({ eq: (_k, v) => v });
          return { unique: async () => users.find((u) => u.clerkId === wanted) ?? null };
        },
      }),
    },
  } as unknown as QueryCtx;
}

describe("tool permissions", () => {
  const tool = { ownerId: alice._id };
  it("owner and admin manage; others cannot", () => {
    expect(canManageTool(alice, tool)).toBe(true);
    expect(canManageTool(root, tool)).toBe(true);
    expect(canManageTool(bob, tool)).toBe(false);
    expect(() => assertCanManageTool(bob, tool)).toThrow(/Forbidden/);
  });
  it("only the owner edits content, even admins cannot", () => {
    expect(() => assertToolOwner(alice, tool)).not.toThrow();
    expect(() => assertToolOwner(root, tool)).toThrow(/Forbidden/);
  });
});

describe("loan permissions", () => {
  const loan = { borrowerId: bob._id, lenderId: alice._id };
  it("lender / borrower / party checks", () => {
    expect(() => assertLender(alice, loan)).not.toThrow();
    expect(() => assertLender(bob, loan)).toThrow(/Forbidden/);
    expect(() => assertLender(root, loan)).toThrow(/Forbidden/);
    expect(() => assertBorrower(bob, loan)).not.toThrow();
    expect(() => assertBorrower(alice, loan)).toThrow(/Forbidden/);
    expect(isLoanParty(alice, loan)).toBe(true);
    expect(isLoanParty({ _id: id("eve") }, loan)).toBe(false);
  });
});

describe("requireUser / requireAdmin", () => {
  const users = [
    { clerkId: "c_alice", role: "user" as const },
    { clerkId: "c_root", role: "admin" as const },
  ];
  it("rejects anonymous and unsynced users", async () => {
    await expect(requireUser(fakeCtx(null, users))).rejects.toThrow(/Not authenticated/);
    await expect(requireUser(fakeCtx("c_ghost", users))).rejects.toThrow(/Not authenticated/);
    expect(await getCurrentUser(fakeCtx(null, users))).toBeNull();
  });
  it("role comes from the users table; admin gate works", async () => {
    expect((await requireUser(fakeCtx("c_alice", users))).role).toBe("user");
    await expect(requireAdmin(fakeCtx("c_alice", users))).rejects.toThrow(/admin only/);
    expect((await requireAdmin(fakeCtx("c_root", users))).role).toBe("admin");
    expect(() => assertAdmin(alice)).toThrow();
  });
});
