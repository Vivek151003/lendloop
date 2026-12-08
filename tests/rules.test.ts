import { describe, expect, it } from "vitest";
import {
  daysBetween,
  findConflict,
  isOverdue,
  keys,
  rangesOverlap,
  validateDateRange,
} from "../convex/lib/loanRules";

const today = "2026-12-08";

describe("validateDateRange", () => {
  it("accepts a valid range, including single day", () => {
    expect(validateDateRange("2026-12-10", "2026-12-12", today)).toBeNull();
    expect(validateDateRange(today, today, today)).toBeNull();
  });
  it("rejects bad format, impossible dates, past, inverted and >90 day ranges", () => {
    expect(validateDateRange("12/10/2026", "2026-12-12", today)).not.toBeNull();
    expect(validateDateRange("2026-02-30", "2026-03-01", today)).not.toBeNull();
    expect(validateDateRange("2026-12-01", "2026-12-12", today)).not.toBeNull();
    expect(validateDateRange("2026-12-12", "2026-12-10", today)).not.toBeNull();
    expect(validateDateRange("2026-12-10", "2027-06-10", today)).not.toBeNull();
  });
});

describe("overlap / conflicts", () => {
  const approved = { _id: "a", status: "approved" as const, startDate: "2026-12-10", endDate: "2026-12-15" };
  it("overlaps inclusively", () => {
    expect(rangesOverlap(approved, { startDate: "2026-12-15", endDate: "2026-12-20" })).toBe(true);
    expect(rangesOverlap(approved, { startDate: "2026-12-16", endDate: "2026-12-20" })).toBe(false);
    expect(rangesOverlap(approved, { startDate: "2026-12-01", endDate: "2026-12-09" })).toBe(false);
  });
  it("only approved loans block; pending/returned do not; ignoreId skips self", () => {
    const range = { startDate: "2026-12-12", endDate: "2026-12-13" };
    expect(findConflict([approved], range)?._id).toBe("a");
    expect(findConflict([{ ...approved, status: "pending" }], range)).toBeUndefined();
    expect(findConflict([{ ...approved, status: "returned" }], range)).toBeUndefined();
    expect(findConflict([approved], range, "a")).toBeUndefined();
  });
});

describe("overdue", () => {
  it("is overdue only when approved and past endDate", () => {
    const base = { startDate: "2026-12-01", endDate: "2026-12-07" };
    expect(isOverdue({ ...base, status: "approved" }, today)).toBe(true);
    expect(isOverdue({ ...base, endDate: today, status: "approved" }, today)).toBe(false);
    expect(isOverdue({ ...base, status: "returned" }, today)).toBe(false);
    expect(isOverdue({ ...base, status: "pending" }, today)).toBe(false);
  });
  it("counts days", () => {
    expect(daysBetween("2026-12-05", today)).toBe(3);
  });
});

describe("idempotency keys", () => {
  it("are deterministic per loan+date / event / execution", () => {
    expect(keys.reminder("L1", "2026-12-08")).toBe("reminder:L1:2026-12-08");
    expect(keys.reminder("L1", "2026-12-08")).toBe(keys.reminder("L1", "2026-12-08"));
    expect(keys.reminder("L1", "2026-12-09")).not.toBe(keys.reminder("L1", "2026-12-08"));
    expect(keys.notification("L1:approved")).toBe("notification:L1:approved");
    expect(keys.failure("42")).toBe("failure:42");
  });
});
