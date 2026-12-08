import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyBearer, verifySignature } from "./lib/hmac";
import { ISO_DATE, keys } from "./lib/loanRules";

const http = httpRouter();

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

/** Bearer token + HMAC (with replay window). Returns an error Response or null if OK. */
async function authenticate(request: Request, body: string): Promise<Response | null> {
  const bearer = process.env.N8N_TO_LENDLOOP_BEARER ?? "";
  const secret = process.env.N8N_TO_LENDLOOP_HMAC_SECRET ?? "";
  if (!verifyBearer(request.headers.get("authorization"), bearer)) return json({ error: "unauthorized" }, 401);
  const result = await verifySignature({
    secret,
    body,
    timestamp: request.headers.get(TIMESTAMP_HEADER),
    signature: request.headers.get(SIGNATURE_HEADER),
  });
  if (!result.ok) return json({ error: "unauthorized" }, 401); // reason intentionally not echoed
  return null;
}

async function readJson(body: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = JSON.parse(body);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const str = (x: unknown, max = 200): string | null =>
  typeof x === "string" && x.length > 0 && x.length <= max ? x : null;

http.route({
  path: "/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const denied = await authenticate(request, "");
    if (denied) return denied;
    return json(await ctx.runQuery(internal.events.overdueLoans, {}));
  }),
});

http.route({
  path: "/reminder-result",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const raw = await request.text();
    const denied = await authenticate(request, raw);
    if (denied) return denied;
    const b = await readJson(raw);
    const loanId = str(b?.loanId, 64);
    const date = str(b?.date, 10);
    const status = b?.status === "sent" || b?.status === "failed" ? b.status : null;
    if (!b || !loanId || !date || !ISO_DATE.test(date) || !status) return json({ error: "bad request" }, 400);
    try {
      const res = await ctx.runMutation(internal.events.record, {
        type: "reminder",
        idempotencyKey: keys.reminder(loanId, date),
        loanId: loanId as Id<"loans">,
        status,
        detail: str(b.detail, 300) ?? undefined,
      });
      return json(res);
    } catch {
      return json({ error: "bad request" }, 400);
    }
  }),
});

http.route({
  path: "/notification-result",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const raw = await request.text();
    const denied = await authenticate(request, raw);
    if (denied) return denied;
    const b = await readJson(raw);
    const loanId = str(b?.loanId, 64);
    const eventId = str(b?.eventId, 120);
    const status = b?.status === "sent" || b?.status === "failed" ? b.status : null;
    if (!b || !loanId || !eventId || !status) return json({ error: "bad request" }, 400);
    try {
      const res = await ctx.runMutation(internal.events.record, {
        type: "notification",
        idempotencyKey: keys.notification(eventId),
        loanId: loanId as Id<"loans">,
        status,
        detail: str(b.detail, 300) ?? undefined,
      });
      return json(res);
    } catch {
      return json({ error: "bad request" }, 400);
    }
  }),
});

http.route({
  path: "/failure-result",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const raw = await request.text();
    const denied = await authenticate(request, raw);
    if (denied) return denied;
    const b = await readJson(raw);
    const executionId = str(b?.executionId, 64);
    const workflow = str(b?.workflow, 100) ?? "unknown";
    if (!b || !executionId) return json({ error: "bad request" }, 400);
    const message = str(b.message, 300) ?? "no message";
    const loanId = str(b.loanId, 64);
    try {
      const res = await ctx.runMutation(internal.events.record, {
        type: "failure",
        idempotencyKey: keys.failure(executionId),
        loanId: loanId ? (loanId as Id<"loans">) : undefined,
        status: "failed",
        detail: `${workflow}: ${message}`,
      });
      return json(res);
    } catch {
      return json({ error: "bad request" }, 400);
    }
  }),
});

export default http;
