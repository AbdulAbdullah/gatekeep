# Hackathon log

- **Project:** Gatekeep
- **Event:** Build Break
- **What it does:** Exception-only AI agent firewall with risk-tiered undo windows, PR-style inline-edit approval cards, and policies learned from rejections.
- **Live app:** https://impartial-sturgeon-220.convex.site
- **Repo:** https://github.com/AbdulAbdullah/gatekeep
- **Frontend:** Convex static hosting
- **Convex deployment:** https://impartial-sturgeon-220.convex.cloud
- **Components:** @convex-dev/static-hosting
- **Partner stack:** convex, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, internal mutations, scheduled functions, HTTP actions, realtime queries, registered component
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-24T17:46:21Z
- **Last updated:** 2026-12-25T07:33:23Z

## Partner evidence

- **Convex:** schema, deterministic policy engine, scheduled undo windows, atomic stats, audit log, HTTP webhook, static hosting component, and realtime client (`convex/convex.config.ts`, `convex/schema.ts`, `convex/policyEngine.ts`, `convex/actions.ts`, `convex/policies.ts`, `convex/http.ts`, `src/main.tsx`, `src/App.tsx`)
- **Sentry:** error boundary, optional client DSN telemetry, and execution-failure capture — wired in and active when `VITE_SENTRY_DSN` is configured (`src/lib/telemetry.ts`, `src/main.tsx`, `package.json`)

## Log

### 2026-12-24
Scaffolded the Convex `react-vite` starter template with no authentication. Defined the `numbers` table with `listNumbers`, `addNumber`, and `myAction`, and connected the React client to read and add numbers in realtime. Timestamp comes from local file modification times because Git is not initialized yet. Convex features: schema, tables, queries, mutations, actions, realtime queries (`convex/schema.ts`, `convex/myFunctions.ts`, `src/main.tsx`, `src/App.tsx`, `package.json`).

### 2026-12-25
Built Gatekeep end-to-end (replacing the starter template) with deterministic policy evaluation, tiered server-scheduled undo windows (`ctx.scheduler.runAfter` and `ctx.scheduler.cancel`), atomic counters, PR-style before/after diff cards with inline editing, feedback-to-policy learning, a dry-run policy simulator, an immutable audit stream, and a `POST /api/actions` HTTP webhook. Wired `@sentry/react` with an error boundary and optional `VITE_SENTRY_DSN` failure/breadcrumb capture, and verified 12 automated tests (Vitest + `convex-test`), typecheck, ESLint, and Vite production build locally. Timestamps come from local file times because Git is not initialized yet. Convex features: schema, tables, indexes, queries, mutations, internal mutations, scheduled functions, HTTP actions, realtime queries (`convex/schema.ts`, `convex/policyEngine.ts`, `convex/helpers.ts`, `convex/seed.ts`, `convex/actions.ts`, `convex/policies.ts`, `convex/http.ts`, `convex/gatekeep.test.ts`, `src/lib/telemetry.ts`, `src/App.tsx`, `src/components/`).

### 2026-12-25
Mounted `@convex-dev/static-hosting` at `/` with app HTTP routes scoped under `/api`, added the `npm run deploy` script, and fixed Convex `tsc` typing in `convex/gatekeep.test.ts`. Deployed the production backend to `https://impartial-sturgeon-220.convex.cloud` and uploaded the built frontend to `https://impartial-sturgeon-220.convex.site` (serving `/`, `/api/health`, and `/api/actions`). Convex features: registered component, HTTP actions (`convex/convex.config.ts`, `convex/http.ts`, `package.json`).

### 2026-12-25 - 72bd5b9
Initialized Git and pushed the Gatekeep repository to `https://github.com/AbdulAbdullah/gatekeep` (`main` branch, commit `72bd5b9`) with `hackathon.md` tracked.
