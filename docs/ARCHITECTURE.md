# LendLoop architecture

## Components
| Piece | Responsibility |
|---|---|
| Next.js (App Router) | UI. Route gate via Clerk middleware for `/dashboard` and `/admin` only; not a security boundary. |
| Clerk | Authentication. JWT template `convex` is validated by Convex (`convex/auth.config.ts`). |
| Convex | Data, business rules, RBAC, audit (`automationEvents`), scheduled actions, HTTP endpoints for n8n. |
| n8n (Docker) | Three workflows; secrets from env vars. |
| cloudflared | Quick tunnel exposing only n8n's webhook to Convex cloud. |

## Data model
`users` (clerkId, role, name, email, trustedLender) · `tools` (ownerId, name, category, condition, description, status, createdAt) · `loans` (toolId, borrowerId, lenderId, startDate, endDate, status, returnedAt) · `automationEvents` (loanId?, type, idempotencyKey **unique**, status, detail, createdAt).

Tool `status` is `on_loan` while any approved, unreturned loan exists for it (set on approve, cleared on return when none remain). Date-range conflicts are checked against approved loans on request **and again on approve** (two overlapping pending requests cannot both be approved).

## Flows
1. **Notification**: loan mutation → `ctx.scheduler.runAfter(0, internal.automation.sendNotification)` → builds minimal payload (`events.buildNotificationPayload`) → POST to n8n with `x-lendloop-timestamp` / `x-lendloop-signature` (`sha256=` HMAC over `ts.body`), 10 s timeout, 3 attempts (1 s, 2 s backoff). Total failure ⇒ `failure` event (`notification-failed:<eventId>`). Recipient: lender for new/cancelled requests, borrower otherwise. n8n verifies signature + 5-min window first (`401` otherwise), logs (and optionally posts to Discord), then POSTs `/notification-result`, recorded under `notification:<eventId>`. Delivery is at-least-once; the audit row is exactly-once.
2. **Overdue reminders**: daily 09:00 → signed `GET /overdue-loans` (approved loans with `endDate < today(UTC)` that have no `sent` reminder for today) → one mock reminder per borrower → `POST /reminder-result` keyed `reminder:<loanId>:<date>`.
3. **Errors**: n8n error workflow → log → `POST /failure-result` keyed `failure:<executionId>` → optional Discord alert.

The latest 3 events per loan are returned with `myRequests`/`incoming` and rendered as "Reminder sent 2 days ago".

## Auth model
- `convex/lib/auth.ts`: `getCurrentUser`/`requireUser`/`requireAdmin`, `canManageTool`, `assertToolOwner`, `assertLender`, `assertBorrower`, `isLoanParty`.
- Every public Convex function except `tools.listPublic` calls `requireUser` first. Admin functions call `requireAdmin`.
- `users.syncMe` always creates `role: "user"`. `admin.bootstrapAdmin` is `internalMutation`: only reachable from the CLI/dashboard.
- Matrix: owner edits/deletes own tools; admin may *remove* any tool (cancelling its open loans) but not edit it; only the lender approves/declines/marks returned; only the borrower cancels; admin sees all loans read-only.
- n8n → Convex HTTP: bearer token **and** HMAC (replay window), both constant-time; endpoints validate shape and build the idempotency key server-side so a caller cannot choose arbitrary keys.

## Data minimization
See README "Security & data-minimization decisions". In short: public data = name + category; no emails in any client-facing query; webhook payload carries only what a notification needs; logs mask contact; failure messages strip URLs.

## Generated Convex files
`npx convex codegen` needs a deployment, so `convex/_generated/*` was hand-written in the standard shape. `npx convex dev` will overwrite them; if a new module is added before then, add it to `api.d.ts`.

## Verified vs not verified
Verified by tests/builds: HMAC, RBAC, loan rules, idempotency, overdue query, scheduled-action path (convex-test), and the n8n Code-node scripts executed against the Convex HMAC code. **Not verified end-to-end** (needs the user's accounts/Docker): live Clerk sign-in, a real Convex deployment, importing the workflows into a running n8n, the tunnel.
