// @vitest-environment node
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { signBody, verifySignature } from "../convex/lib/hmac";

const require = createRequire(import.meta.url);
const dir = join(__dirname, "..", "n8n", "workflows");
type WfNode = { name: string; type: string; parameters: Record<string, unknown>; retryOnFail?: boolean };
type Wf = { name: string; nodes: WfNode[]; connections: Record<string, unknown>; settings: Record<string, unknown> };
const load = (f: string): Wf => JSON.parse(readFileSync(join(dir, f), "utf8"));
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...a: unknown[]) => Promise<Array<{ json: Record<string, unknown> }>>;

/** Runs a Code node's jsCode with a minimal n8n-like sandbox. */
function runCode(wf: Wf, nodeName: string, ctx: { env: Record<string, string>; input: unknown[]; named?: Record<string, unknown>; binary?: string }) {
  const node = wf.nodes.find((n) => n.name === nodeName)!;
  const fn = new AsyncFunction("require", "$env", "$input", "$", "$json", String(node.parameters.jsCode));
  const input = {
    first: () => ctx.input[0],
    all: () => ctx.input,
  };
  const named = (name: string) => ({ first: () => ({ json: ctx.named?.[name] }) });
  const helpers = {
    getBinaryDataBuffer: async () => {
      if (ctx.binary === undefined) throw new Error("no binary");
      return Buffer.from(ctx.binary);
    },
  };
  return fn.call({ helpers }, require, ctx.env, input, named, (ctx.input[0] as { json: unknown })?.json);
}

describe("exported workflows", () => {
  it("parse, are inactive, and wire only to existing nodes", () => {
    expect(files.sort()).toEqual(["error-workflow.json", "overdue-reminders.json", "request-notification.json"]);
    for (const f of files) {
      const wf = load(f);
      const names = new Set(wf.nodes.map((n) => n.name));
      expect(names.size).toBe(wf.nodes.length);
      for (const [src, c] of Object.entries(wf.connections)) {
        expect(names.has(src)).toBe(true);
        for (const outs of (c as { main: Array<Array<{ node: string }>> }).main)
          for (const t of outs) expect(names.has(t.node)).toBe(true);
      }
    }
  });

  it("every HTTP node has a timeout and retries; workflows have an execution timeout", () => {
    for (const f of files) {
      const wf = load(f);
      expect(wf.settings.executionTimeout).toBeTruthy();
      for (const n of wf.nodes.filter((x) => x.type.endsWith("httpRequest"))) {
        expect((n.parameters.options as { timeout?: number }).timeout).toBeGreaterThan(0);
        expect(n.retryOnFail).toBe(true);
      }
    }
  });

  it("contain no secrets: no inline keys/tokens, only $env references", () => {
    for (const f of files) {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text).not.toMatch(/sk_(test|live)_/);
      expect(text).not.toMatch(/discord(app)?\.com\/api\/webhooks\/\d+/);
      expect(text).not.toMatch(/trycloudflare\.com|\.convex\.(site|cloud)/);
      expect(text).not.toMatch(/"credentials"/);
      expect(text).not.toMatch(/Bearer [A-Za-z0-9_-]{20,}/);
      expect(text).toMatch(/\$env\./);
    }
  });
});

describe("n8n Code nodes agree with the Convex HMAC implementation", () => {
  const env = {
    LENDLOOP_TO_N8N_HMAC_SECRET: "to-n8n-secret",
    N8N_TO_LENDLOOP_HMAC_SECRET: "from-n8n-secret",
    CONVEX_SITE_URL: "https://example.convex.site",
  };
  const wf = load("request-notification.json");
  const body = JSON.stringify({ eventId: "L:pending", loanId: "L", type: "request.created", status: "pending" });
  const webhookItem = (ts: string, sig: string) => ({ json: { headers: { "x-lendloop-timestamp": ts, "x-lendloop-signature": sig }, body: JSON.parse(body) } });

  it("accepts a payload signed by Convex's signBody", async () => {
    const { timestamp, signature } = await signBody(env.LENDLOOP_TO_N8N_HMAC_SECRET, body);
    const [out] = await runCode(wf, "Verify signature", { env, input: [webhookItem(timestamp, signature)], binary: body });
    expect(out.json.valid).toBe(true);
  });

  it("rejects bad signature, stale timestamp and missing headers", async () => {
    const good = await signBody(env.LENDLOOP_TO_N8N_HMAC_SECRET, body);
    const tampered = await runCode(wf, "Verify signature", { env, input: [webhookItem(good.timestamp, good.signature)], binary: body + " " });
    expect(tampered[0].json.valid).toBe(false);
    const stale = await signBody(env.LENDLOOP_TO_N8N_HMAC_SECRET, body, Math.floor(Date.now() / 1000) - 3600);
    const old = await runCode(wf, "Verify signature", { env, input: [webhookItem(stale.timestamp, stale.signature)], binary: body });
    expect(old[0].json).toMatchObject({ valid: false, reason: "timestamp outside window" });
    const none = await runCode(wf, "Verify signature", { env, input: [{ json: { headers: {}, body: {} } }], binary: body });
    expect(none[0].json.valid).toBe(false);
  });

  it("write-back signed by n8n verifies with Convex's verifySignature", async () => {
    const formatted = { eventId: "L:pending", loanId: "L", message: "m", recipientMasked: "a***@x.io" };
    const [out] = await runCode(wf, "Log + sign write-back", { env, input: [{ json: {} }], named: { "Format notification": formatted } });
    const j = out.json as { url: string; body: string; ts: string; sig: string };
    expect(j.url).toBe("https://example.convex.site/notification-result");
    expect((await verifySignature({ secret: env.N8N_TO_LENDLOOP_HMAC_SECRET, body: j.body, timestamp: j.ts, signature: j.sig })).ok).toBe(true);
    expect(JSON.parse(j.body)).toEqual({ loanId: "L", eventId: "L:pending", status: "sent", detail: "mock-log" });
  });

  it("GET signature for /overdue-loans signs an empty body", async () => {
    const b = load("overdue-reminders.json");
    const [out] = await runCode(b, "Sign GET", { env, input: [{ json: {} }] });
    const j = out.json as { ts: string; sig: string };
    expect((await verifySignature({ secret: env.N8N_TO_LENDLOOP_HMAC_SECRET, body: "", timestamp: j.ts, signature: j.sig })).ok).toBe(true);
  });

  it("reminder write-back uses idempotency inputs loanId + date and masks contact in logs", async () => {
    const b = load("overdue-reminders.json");
    const item = { json: { loanId: "L1", date: "2026-12-08", toolName: "Drill", daysOverdue: 3, endDate: "2026-12-05", borrower: { name: "Bob", contact: "bob@example.com" } } };
    const logs: string[] = [];
    const orig = console.log;
    console.log = (...a: unknown[]) => void logs.push(a.join(" "));
    const out = await runCode(b, "Send reminder (mock) + sign", { env, input: [item] });
    console.log = orig;
    expect(JSON.parse((out[0].json as { body: string }).body)).toMatchObject({ loanId: "L1", date: "2026-12-08", status: "sent" });
    expect(logs.join("\n")).toContain("b***@example.com");
    expect(logs.join("\n")).not.toContain("bob@example.com");
  });

  it("error workflow strips URLs from failure messages", async () => {
    const c = load("error-workflow.json");
    const err = { execution: { id: "77", lastNodeExecuted: "Discord", error: { message: "boom https://discord.com/api/webhooks/1/TOKEN failed" } }, workflow: { name: "wf" } };
    const origErr = console.error;
    console.error = () => {};
    const [out] = await runCode(c, "Log + sign failure record", { env, input: [{ json: err }] });
    console.error = origErr;
    const body = JSON.parse((out.json as { body: string }).body);
    expect(body.executionId).toBe("77");
    expect(body.message).not.toContain("TOKEN");
    expect(body.message).toContain("<url>");
  });
});
