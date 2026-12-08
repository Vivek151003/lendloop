/**
 * HMAC-SHA256 signing / verification (Web Crypto; works in the Convex runtime,
 * Node 20 and the edge runtime used by the tests).
 *
 * Signed message = `${timestamp}.${body}` where timestamp is unix SECONDS.
 * Header format:  x-lendloop-timestamp: <seconds>
 *                 x-lendloop-signature: sha256=<hex>
 */
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const SIGNATURE_HEADER = "x-lendloop-signature";
export const DEFAULT_TOLERANCE_SECONDS = 300;

const encoder = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

/** Constant-time string comparison (length is not secret: both are hex digests). */
export function timingSafeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export async function signBody(
  secret: string,
  body: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000),
): Promise<{ timestamp: string; signature: string }> {
  const timestamp = String(timestampSeconds);
  const signature = "sha256=" + (await hmacHex(secret, `${timestamp}.${body}`));
  return { timestamp, signature };
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export async function verifySignature(opts: {
  secret: string;
  body: string;
  timestamp: string | null | undefined;
  signature: string | null | undefined;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): Promise<VerifyResult> {
  const { secret, body, timestamp, signature } = opts;
  if (!secret) return { ok: false, reason: "secret not configured" };
  if (!timestamp || !signature) return { ok: false, reason: "missing signature headers" };
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad timestamp" };
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = opts.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (Math.abs(now - Number(timestamp)) > tolerance) {
    return { ok: false, reason: "timestamp outside tolerance window" };
  }
  const expected = "sha256=" + (await hmacHex(secret, `${timestamp}.${body}`));
  return timingSafeEqual(expected, signature)
    ? { ok: true }
    : { ok: false, reason: "signature mismatch" };
}

/** Verifies `Authorization: Bearer <token>` in constant time. */
export function verifyBearer(header: string | null | undefined, expected: string): boolean {
  if (!expected || !header) return false;
  const m = /^Bearer (.+)$/.exec(header);
  return m ? timingSafeEqual(m[1], expected) : false;
}
