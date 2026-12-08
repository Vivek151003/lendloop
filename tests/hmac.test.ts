import { describe, expect, it } from "vitest";
import { signBody, timingSafeEqual, verifyBearer, verifySignature } from "../convex/lib/hmac";

const secret = "test-secret";
const body = JSON.stringify({ eventId: "l1:pending", status: "pending" });

describe("hmac", () => {
  it("round-trips a valid signature", async () => {
    const { timestamp, signature } = await signBody(secret, body, 1_000_000);
    const r = await verifySignature({ secret, body, timestamp, signature, nowSeconds: 1_000_010 });
    expect(r.ok).toBe(true);
  });

  it("matches a known HMAC-SHA256 vector (n8n Code node must agree)", async () => {
    const { signature } = await signBody("key", "hello", 1);
    // HMAC-SHA256(key="key", msg="1.hello")
    const { createHmac } = await import("node:crypto");
    expect(signature).toBe("sha256=" + createHmac("sha256", "key").update("1.hello").digest("hex"));
  });

  it("rejects a tampered body", async () => {
    const { timestamp, signature } = await signBody(secret, body, 1_000_000);
    const r = await verifySignature({ secret, body: body + " ", timestamp, signature, nowSeconds: 1_000_000 });
    expect(r).toEqual({ ok: false, reason: "signature mismatch" });
  });

  it("rejects a wrong secret", async () => {
    const { timestamp, signature } = await signBody("other", body, 1_000_000);
    const r = await verifySignature({ secret, body, timestamp, signature, nowSeconds: 1_000_000 });
    expect(r.ok).toBe(false);
  });

  it("rejects stale and future timestamps (replay window)", async () => {
    const { timestamp, signature } = await signBody(secret, body, 1_000_000);
    const stale = await verifySignature({ secret, body, timestamp, signature, nowSeconds: 1_000_301 });
    const future = await verifySignature({ secret, body, timestamp, signature, nowSeconds: 999_000 });
    expect(stale.ok).toBe(false);
    expect(future.ok).toBe(false);
  });

  it("rejects missing headers, bad timestamp, empty secret", async () => {
    expect((await verifySignature({ secret, body, timestamp: null, signature: null })).ok).toBe(false);
    expect((await verifySignature({ secret, body, timestamp: "abc", signature: "x" })).ok).toBe(false);
    const { timestamp, signature } = await signBody(secret, body, 5);
    expect((await verifySignature({ secret: "", body, timestamp, signature, nowSeconds: 5 })).ok).toBe(false);
  });

  it("timingSafeEqual and verifyBearer", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
    expect(verifyBearer("Bearer s3cret", "s3cret")).toBe(true);
    expect(verifyBearer("Bearer nope", "s3cret")).toBe(false);
    expect(verifyBearer(null, "s3cret")).toBe(false);
    expect(verifyBearer("Bearer x", "")).toBe(false);
  });
});
