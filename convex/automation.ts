import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signBody } from "./lib/hmac";
import { keys, notificationEventId } from "./lib/loanRules";

const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 10_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Scheduled from loan mutations. POSTs a signed, minimal payload to the n8n
 * webhook with timeout + exponential backoff (1s, 2s). If every attempt fails a
 * `failure` automation event is recorded so it is visible in the app.
 */
export const sendNotification = internalAction({
  args: { loanId: v.id("loans"), status: v.string() },
  handler: async (ctx, { loanId, status }) => {
    const eventId = notificationEventId(loanId, status);
    const fail = async (detail: string) => {
      console.error(`[automation] notification ${eventId} failed: ${detail}`);
      await ctx.runMutation(internal.events.record, {
        type: "failure",
        idempotencyKey: keys.notificationFailure(eventId),
        loanId,
        status: "failed",
        detail,
      });
    };

    const url = process.env.N8N_NOTIFY_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_TO_N8N_HMAC_SECRET;
    if (!url || !secret) return await fail("n8n webhook not configured");

    const payload = await ctx.runQuery(internal.events.buildNotificationPayload, { loanId, status });
    if (!payload) return;
    const body = JSON.stringify(payload);

    let lastError = "unknown";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        // Fresh timestamp per attempt so retries stay inside the replay window.
        const { timestamp, signature } = await signBody(secret, body);
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [TIMESTAMP_HEADER]: timestamp,
            [SIGNATURE_HEADER]: signature,
          },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (res.ok) return;
        lastError = `HTTP ${res.status}`;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) break; // not retryable
      } catch (e) {
        lastError = e instanceof Error ? e.message : "request error";
      }
      if (attempt < MAX_ATTEMPTS) await sleep(1000 * 2 ** (attempt - 1));
    }
    await fail(lastError);
  },
});
