# Gatekeep — Build & Deployment Plan

**Project:** Gatekeep (Exception-Only Agent Firewall)  
**Event:** Build Break (Week 2 closes Sunday, Dec 27, 2026)  
**Stack:** Convex (`^1.52.0`) + React (Vite) + Tailwind CSS v4 + **Sentry** (`@sentry/react`)

---

## 1. What We Are Building

Gatekeep fixes the **93% approval fatigue problem** in AI agent workflows. Instead of pausing an agent on every tool call with blind Approve/Deny pop-ups, Gatekeep acts as an **exception-only firewall**:

1. **Tiered Undo Windows (no blocking waits for medium-risk actions)**
   - **Low risk:** Auto-executes silently into the audit trail.
   - **Medium risk (reversible):** Starts a live server-backed countdown via `ctx.scheduler.runAfter` (35s demo window). Silence commits the action; one tap cancels and rolls back atomically.
   - **High risk (irreversible / rule-breaking):** Hard-blocks until explicit human review.
2. **PR-Style Action Cards (no hidden context)**
   - Every card shows **Before → After monospace diff**, **blast radius & reversibility**, **matched rule + reason**, and **inline editing** (edit refund `$`, discount `%`, email body, or target count right inside the card and approve in one click).
3. **Policies Learned from Rejections & Edits ("Stop asking me this")**
   - Rejecting or editing an action suggests a reusable deterministic guardrail rule (e.g., *"Block discounts > 15%"* or *"Hold emails to VIP customers"*).
   - One click saves the rule so the next matching action is caught automatically, visibly lowering the **Interruption Rate %**.
4. **Live Agent Webhook (`POST /api/actions`)**
   - External agents or `curl` can submit proposed actions directly and receive `{ actionId, decision, status, matchedPolicy, undoExpiresAt }`.
5. **Sentry Observability**
   - React Error Boundary, client exception capture, and simulated execution-failure telemetry routed through `@sentry/react` when `VITE_SENTRY_DSN` is configured (no secrets required locally).

**Demo domain:** E-commerce Support Ops (refunds, discounts, customer emails, bulk order updates, internal notes).

---

## 2. Architecture

- `convex/schema.ts` — `policies`, `actions`, `auditLogs`, `stats` (single atomic counter doc `key: "global"`).
- `convex/policyEngine.ts` — Pure deterministic rule evaluator, blast-radius/diff generator, and rejection/edit → suggested policy generator.
- `convex/seed.ts` — Idempotent `seedDefaults` mutation (starter policies + initial stats doc).
- `convex/actions.ts` — `submitAction`, `runDemoBatch`, `cancelUndoAction`, `executeUndoNow`, `approveAction` (with inline edit), `rejectAction`, `simulateFailureAction` (proves Sentry capture path), `finalizeUndoAction` (`internalMutation` with idempotent status guard), `listQueue`, `listHistory`, `listAuditLogs`, `getStats`.
- `convex/policies.ts` — `listPolicies`, `createPolicy`, `createPolicyFromSuggestion`, `togglePolicy`, `deletePolicy`, `simulatePolicyCheck`.
- `convex/http.ts` — `POST /api/actions` and `GET /api/health` HTTP actions.
- `src/lib/telemetry.ts` — Sentry initialization, breadcrumbs, and safe error/event capture helper.
- `src/App.tsx` + focused components under `src/components/` — Operational control room UI.
- `convex/policyEngine.test.ts` — Automated Vitest unit tests (plus `convex-test` backend verification when installed).

---

## 3. Build Phases

1. **Plan & Dependencies** — Save this plan, install `@sentry/react` (plus `vitest` and `convex-test` as devDependencies).
2. **Convex Backend** — Implement schema, deterministic policy engine, seeding, action/undo/approval/rejection mutations, queries, and HTTP webhook.
3. **Sentry Wiring** — Add `src/lib/telemetry.ts`, wrap root with Sentry Error Boundary in `src/main.tsx`, and add `.env.example` (env var names only, never real values).
4. **Frontend Control Room** — Build KPI strip (including live Interruption Rate %), 1-click Agent Batch runner, Undo Window strip with live client-side countdowns, PR-style inline-edit Decision Cards, 1-click "Save as standing rule?" prompt, Policies CRUD + dry-run Simulator, Audit trail, and Webhook `curl` panel.
5. **Verification** — Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`. Confirm all tests and checks pass.
6. **Log & Deployment Prep** — Update `hackathon.md` from actual local evidence (Convex + Sentry) and document exact deploy steps.

---

## 4. Deployment Guide (After Local Verification)

1. **Deploy Convex Backend**
   - Option A (your Convex account): run `npx convex dev` to verify locally, then `npx convex deploy`.
   - Option B (no account yet): follow `node_modules/convex/docs/auth.md` to provision a temporary 5-day project via `POST https://api.convex.dev/api/agents/provision`, deploy with a short-lived deploy key, and claim it later in ~1 minute.
2. **Configure Environment Variables**
   - Copy `.env.example` to `.env.local` (git-ignored) and set `VITE_CONVEX_URL` (and optionally `VITE_SENTRY_DSN` for live Sentry reporting).
3. **Deploy Frontend**
   - Run `npm run build` with `VITE_CONVEX_URL` set and deploy `dist/` publicly (Convex static hosting, Vercel, or Netlify).
4. **Smoke-Test Live**
   - Open the live URL, click **Run Agent Batch**, verify live countdown → cancel vs. execute, inline edit + approve, reject → save learned rule, and test `POST <convex-site-url>/api/actions`.
5. **Build Break Submission**
   - Run `/buildbreak check` to verify public GitHub repo, live URL, partner stack (`convex, sentry`), start date ≥ `2026-12-14`, and `hackathon.md` status.
   - Commit & push to a public GitHub repo, then submit at `https://buildbreak.sh` before **Sunday, Dec 27, 2026**.
