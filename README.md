# LendLoop

> Borrow what you need. Lend what you don't.

A neighborhood tool-lending board. Next.js + Clerk (auth) + Convex (DB, backend, HTTP actions) + n8n (automation). Everything runs on free tiers.

## Features
- **Public page**: name, tagline, read-only list of available tools (**name + category only**, no owner data) and a "Sign in to lend or borrow" button.
- **Signed-in**: list tools, request to borrow (date range validated, no overlap with approved loans, never your own tool), approve/decline incoming requests, mark returned. Tabs: Browse (category filter + availability), My listings, My requests, Incoming requests. Each loan shows recent automation activity ("Reminder sent 2 days ago").
- **Roles** (enforced in Convex): `admin` can remove any listing, see all loans, mark a **Trusted Lender**; `user` manages only their own listings/requests.
- **n8n**: signed request notifications, daily overdue reminders, error workflow that writes failures back to Convex.

## Architecture
```mermaid
flowchart LR
  B[Browser<br/>Next.js + Clerk] -- Clerk JWT --> C[(Convex<br/>queries / mutations<br/>RBAC + audit)]
  C -- "scheduled internal action<br/>HMAC-signed, minimal payload, retries" --> T{{Cloudflare quick tunnel}}
  T --> N1[n8n: Request notification<br/>verify sig+timestamp -> log/Discord]
  N1 -- "bearer + HMAC<br/>POST /notification-result (idempotent)" --> C
  N2[n8n: Overdue reminders<br/>daily cron] -- "bearer + HMAC<br/>GET /overdue-loans" --> C
  N2 -- "POST /reminder-result<br/>key = loanId+date" --> C
  N3[n8n: Error workflow] -- "POST /failure-result<br/>key = executionId" --> C
```
More detail and the security rationale: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Local setup

Prereqs: Node 20.12 or newer (22 or 24 recommended; the Convex CLI crashes on older 20.x), Docker. All accounts are free tier. Order matters.

### 1. Install
```bash
npm install
cp .env.example .env.local     # then fill in as below
```

### 2. Clerk
1. Create a Clerk application (free plan). Enable email and/or Google sign-in.
2. Copy the **Publishable key** and **Secret key** into `.env.local` (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`).
3. Clerk Dashboard → **JWT Templates** → New → **Convex**. Make sure the template includes the user's `name` and `email` claims (add `"name": "{{user.full_name}}"` and `"email": "{{user.primary_email_address}}"` if missing). Copy the **Issuer** URL (e.g. `https://xxx.clerk.accounts.dev`).

### 3. Convex
```bash
npx convex dev            # logs in, creates a project, writes NEXT_PUBLIC_CONVEX_URL to .env.local, regenerates convex/_generated
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://xxx.clerk.accounts.dev
npx convex env set LENDLOOP_TO_N8N_HMAC_SECRET   "$(openssl rand -hex 32)"
npx convex env set N8N_TO_LENDLOOP_HMAC_SECRET   "$(openssl rand -hex 32)"
npx convex env set N8N_TO_LENDLOOP_BEARER        "$(openssl rand -hex 32)"
npx convex env get LENDLOOP_TO_N8N_HMAC_SECRET   # you need these three values for n8n/.env too
```
Note the **HTTP Actions URL** (`https://<name>.<region>.convex.site`, dashboard → Settings → URL & Deploy Key) for n8n.

### 4. Run the app
```bash
npm run dev      # http://localhost:3000   (keep `npx convex dev` running in another terminal)
```

### 5. First admin
Sign in once so your `users` row exists, then run from the CLI (the function is **internal**, not callable from any client):
```bash
npx convex run admin:bootstrapAdmin '{"email":"you@example.com"}'
```
The **Admin** link then appears in the header. Everyone else is `user`; role is never accepted from the client.

### 6. n8n + tunnel
```bash
cp n8n/.env.example n8n/.env        # fill in CONVEX_SITE_URL and the three secrets (same values as Convex)
docker compose -f n8n/docker-compose.yml up -d
docker compose -f n8n/docker-compose.yml logs cloudflared | grep trycloudflare   # copy https://<random>.trycloudflare.com
```
1. Put that URL in `n8n/.env` as `WEBHOOK_URL=https://<random>.trycloudflare.com/` (trailing slash) and run `docker compose -f n8n/docker-compose.yml up -d n8n` so n8n generates correct webhook URLs.
2. Point Convex at it: `npx convex env set N8N_NOTIFY_WEBHOOK_URL https://<random>.trycloudflare.com/webhook/lendloop-notify`.
3. Open http://localhost:5678 and create the owner account (first run).
4. **Import** the three files in `n8n/workflows/` (Workflows → ⋯ → Import from file). Import **Error workflow** first.
5. In **Request notification** and **Overdue reminders**: Settings → **Error workflow** → "LendLoop - Error workflow". (Workflow IDs only exist after import, so this link can't be pre-baked in the JSON.)
6. **Activate** "Request notification" (webhook is only live on `/webhook/…` when active) and "Overdue reminders".
7. Credentials: the workflows use environment variables (set in `n8n/.env`), so **no n8n credentials are required**. To get Discord notifications, set `DISCORD_WEBHOOK_URL` in `n8n/.env` and recreate the container; empty = mock log only.
8. Quick tunnel URLs change on every restart of `cloudflared`: repeat steps 1–2 when it does.

Watch the mock notifications/reminders: `docker compose -f n8n/docker-compose.yml logs -f n8n`. Run "Overdue reminders" immediately via its **Manual test** trigger.

### Commands
| Command | Purpose |
|---|---|
| `npm run dev` | Next.js dev server |
| `npx convex dev` | Convex dev deployment + codegen |
| `npm run build` | production build |
| `npm run typecheck` / `npm run lint` | `tsc --noEmit` / ESLint |
| `npm test` | vitest (HMAC, RBAC, loan rules, idempotency, workflow Code nodes) |
| `docker compose -f n8n/docker-compose.yml up -d` | n8n + tunnel |

## Environment variables (names only)
| Name | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex deployment URL (written by `npx convex dev`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk publishable key |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk secret key (server only) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk issuer for JWT validation |
| `N8N_NOTIFY_WEBHOOK_URL` | Convex env | Full n8n webhook URL (tunnel + `/webhook/lendloop-notify`) |
| `LENDLOOP_TO_N8N_HMAC_SECRET` | Convex env + n8n env | Signs Convex → n8n payloads |
| `N8N_TO_LENDLOOP_HMAC_SECRET` | Convex env + n8n env | Signs n8n → Convex requests |
| `N8N_TO_LENDLOOP_BEARER` | Convex env + n8n env | Bearer token for n8n → Convex |
| `WEBHOOK_URL` | n8n env | Public (tunnel) base URL n8n advertises |
| `CONVEX_SITE_URL` | n8n env | Convex HTTP Actions URL (`*.convex.site`) |
| `DISCORD_WEBHOOK_URL` | n8n env (optional) | Real notifications instead of mock-only |
| `GENERIC_TIMEZONE` | n8n env (optional) | Schedule timezone (default UTC) |

`next build` works without any env set (placeholders are used); real values are needed to run.

## Security & data-minimization decisions
- **Authorization lives in Convex**, via `convex/lib/auth.ts` (`requireUser`, `requireAdmin`, ownership/party asserts). The UI hides things for UX only. Role is read from the `users` table; the client never sends it. The first admin is created with an internal mutation from the CLI.
- **Public query returns name + category only** (and an opaque id for list keys). No owner, email or description.
- **Emails are never returned to other users.** Lists show display names only. Email is only copied into the n8n payload as the notification recipient contact.
- **Webhook payload is minimal**: event id, type, status, tool name, recipient name/contact, dates, opaque loan id. No free-text descriptions, no other party's details.
- **Signed requests both ways**: HMAC-SHA256 over `timestamp.body`, 5-minute window against replay, constant-time compare. n8n → Convex additionally requires a bearer token. Failed auth returns a generic 401 (no reason leaked).
- **Idempotent write-backs**: server-built unique keys (`notification:<eventId>`, `reminder:<loanId>:<date>`, `failure:<executionId>`); duplicates are no-ops, so retries never double-record.
- **Reliability**: Convex → n8n is a scheduled internal action (mutations never block), 10 s timeout, 3 attempts with exponential backoff, and a `failure` event recorded if all fail. n8n HTTP nodes: 10 s timeout, 3 tries with 2 s wait (n8n's wait is fixed, not exponential). Execution timeout 120 s. Errors route to the error workflow, which logs and writes a failure record back (URLs stripped from messages).
- **Safe logging**: logs mask contact (`b***@x.com`); Discord messages contain no contact details.
- **Secrets** only in env vars (Convex env, `n8n/.env`, `.env.local`), all git-ignored. Workflow JSON contains `$env.*` references only (a test checks this).
- Admin cannot rewrite someone's listing or answer loans on their behalf (least privilege): admin = remove listings, view loans, set trusted lender.

## What I'd change for production
- Named Cloudflare tunnel (or a real host with TLS) instead of a quick tunnel; pin n8n image version; n8n behind SSO/IP allow-list, Postgres backend, encrypted credentials store with `N8N_ENCRYPTION_KEY`.
- Real delivery channel (email/SMS provider) with delivery receipts, and a dead-letter queue + alert for notifications that exhaust retries.
- Per-user rate limits on mutations; pagination on all lists; Convex indexes by date for large overdue scans.
- Rotating, versioned HMAC secrets (accept old+new during rotation); store only secret hashes server-side where possible.
- Audit trail beyond `automationEvents` (who approved/removed what, immutable), data-retention policy, account deletion/export.
- Persist workflow `errorWorkflow` link via n8n CLI/API in deployment automation; CI that imports workflows into an n8n test instance.
- Timezone-aware "overdue" per user (currently UTC dates).
