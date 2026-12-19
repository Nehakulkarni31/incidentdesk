# IncidentDesk

Incident tracker for small DevOps/SRE teams. Log service incidents, move them through a controlled workflow, keep a timeline of everything that happened, and watch SLA compliance and response-time metrics (MTTA / MTTR) at a glance.

**Live demo:** https://incidentdesk-omega.vercel.app

*(Note: The backend runs on Render's free tier, so the first load may take upto one minute to wake up.)*

## The problem

Small teams usually track outages in chat threads. History is lost, nobody knows which incidents are breaching their response target, and there is no data to improve on. IncidentDesk gives them one place to log incidents, a timeline for each, and the numbers that matter.

## Features

- Create, view, edit and delete incidents (severity: low / medium / high / critical)
- **Status workflow with enforced transitions** (`open → investigating → resolved`, reopen allowed; illegal moves return `409`)
- **Per-incident timeline** (creation, status changes, notes, edits), stored as embedded events
- **SLA tracking and Overdue filter**: due time derived from severity (critical 1h, high 4h, medium 24h, low 72h); breached / met / on-track badges; recalculated from the creation time when severity changes; dedicated `Overdue` filter for unresolved, SLA-breached incidents
- **Dashboard metrics** computed with Mongo aggregations: counts by status and severity, MTTA, MTTR, SLA breaches
- Search (regex-escaped), filters (`status`, `severity`, `overdue`), strict query validation and server-side pagination
- Validation on both layers, central error handling, security headers (`helmet`), `trust proxy` rate limiting, request size limit, and bounded MongoDB / fetch timeouts
- Dockerised, CI on every push, seed script for demo data

## Tech stack

MongoDB + Mongoose · Express · React 18 (Vite) · Node 20 · Jest + Supertest + mongodb-memory-server · Vitest + Testing Library · Docker / Compose · GitHub Actions

## Architecture

```mermaid
flowchart LR
  UI[React SPA] -->|/api| EX[Express]
  EX --> MW[helmet, cors, trust proxy, rate-limit, json limit]
  MW --> R[Routes] --> C[Controllers] --> M[(Mongoose / MongoDB)]
  C --> W[workflow.js: SLA + transition rules]
  EX --> E[Central error middleware]
```

```text
server/src
  app.js                middleware stack (helmet, cors, trust proxy, rate-limit) and routing
  routes/               URL -> controller mapping
  controllers/          request handling, validation, orchestration
  services/workflow.js  pure business rules (SLA, allowed transitions)
  models/Incident.js    schema, indexes, embedded events
  middleware/error.js   maps validation / cast / parse errors to HTTP responses

client/src
  api.js                fetch wrapper with 10s AbortController timeout and error normalisation
  components/           StatsBar, IncidentForm, IncidentList, IncidentDetail, Pagination
  utils/format.js       duration and SLA helpers (unit tested)
```

### API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness and DB state |
| GET | `/api/incidents?status&severity&overdue&q&page&limit` | List with filters and pagination (events excluded for payload size) |
| POST | `/api/incidents` | Create (only whitelisted fields; status always starts `open`) |
| GET | `/api/incidents/:id` | Detail with timeline |
| PATCH | `/api/incidents/:id` | Edit title / service / description / severity (type-checked) |
| POST | `/api/incidents/:id/status` | `{status, message?}` workflow transition |
| POST | `/api/incidents/:id/notes` | `{message}` add timeline note |
| DELETE | `/api/incidents/:id` | Delete |
| GET | `/api/incidents/stats` | Counts, MTTA, MTTR, SLA breaches |

## Setup and run

Prerequisites: Node 20+, and either MongoDB locally / an Atlas URI, or Docker.

**Option A: Docker (one command)**

```bash
docker compose up --build                  # app at http://localhost:8080
docker compose exec api node src/seed.js   # optional demo data
```

**Option B: local**

```bash
cd server && npm install && cp .env.example .env && npm run seed && npm run dev
cd client && npm install && npm run dev    # http://localhost:5173
```

**Tests**

```bash
cd server && npm test    # 27 tests (in-memory Mongo, or MONGO_URI if set)
cd client && npm test    # 9 tests (Vitest + Testing Library)

## Deployment

| Part | Host |
|---|---|
| Client (React/Vite) | Vercel, auto-deploys from `main` |
| API (Express) | Render, auto-deploys from `main` |
| Database | MongoDB Atlas |

Environment variables:
- **API (Render):** `MONGO_URI` (Atlas connection string), `CORS_ORIGIN` (the Vercel URL)
- **Client (Vercel):** `VITE_API_URL` (the Render API URL)
```

## Screenshots

**Dashboard and Overdue filter**

![Dashboard](docs/screenshots/dashboard.png)

**Incident detail and embedded timeline**

![Timeline](docs/screenshots/timeline.png)

**Validation error handling**

![Validation error](docs/screenshots/validation-error.png)

![API Validation 400 Response](docs/screenshots/api-validation-error.png)

**Automated tests passing (36/36) and production build**

![Tests passing](docs/screenshots/test-passing.png)

**GitHub Actions CI green**

![CI green](docs/screenshots/ci-green.png)

## Testing

36 automated tests across backend and frontend.

- **Backend (27 tests: 19 integration + 8 unit, Jest + Supertest):** workflow rules, CRUD, validation, mass-assignment guard, malformed JSON, invalid and unknown IDs, status transitions and timeline events, note length limit (over 500 characters), SLA recalculation, `overdue=true` filtering (including combination with `status=resolved` and invalid parameter rejection), malformed pagination (`page=2junk`), non-string PATCH guards, regex-injection guard, and stats aggregations.
- **Frontend (9 tests, Vitest + Testing Library):** duration and SLA formatting helpers, form submission and server-error display, and Overdue filter query integration (`App.test.jsx`).
- **CI:** GitHub Actions runs the server tests (with a MongoDB healthcheck), client tests, the Vite production build and a live Docker Compose /api/health smoke test on every push to `main` and every pull request.

## Design decisions

- **Status changes are a dedicated endpoint**, not a generic update, so every change is validated against the transition table and recorded in the timeline.
- **Whitelisting fields on create/update** prevents clients from setting `status`, `resolvedAt` or `slaDueAt` directly.
- **Business rules live in `services/workflow.js`**, free of Express and Mongoose, so they are easy to test.
- **Events are embedded** in the incident document: they are always read with it, bounded in size, and need no joins.
- **The list endpoint omits events** to keep payloads small; the detail endpoint loads them.
- **`/stats` is registered before `/:id`**, otherwise Express would treat "stats" as an ID.
- **SLA stays anchored to `createdAt`** when severity changes, so upgrading an incident cannot silently reset a breaching SLA.

## AI development experience (Code0)

The initial project scaffold was drafted with Claude (Anthropic). I then reviewed it, ran it, and extended and hardened it, using the Code0 VS Code extension across five focused tasks: architecture tracing, a controller security review, end-to-end implementation of the Overdue filter, edge-case integration testing, and a production / CI readiness audit.

Code0 was most valuable for fast cross-file navigation, spotting subtle input edge cases such as partial integer parsing (`parseInt("2junk")`), and scaffolding targeted backend and frontend tests. It also produced confident false positives, such as claiming that bodyless POST requests crash Express 4 with a 500 and flagging dev-only Vite proxy URLs. I disproved these by testing with `curl` and inspecting the code directly before rejecting them.

| # | Task | How Code0 helped | What I verified independently | Outcome |
|---|---|---|---|---|
| 1 | Architecture and status-flow trace | Mapped the MERN layers and traced `POST /api/incidents/:id/status` end to end | Read every relevant server and client file line by line, plus `middleware/error.js` | Verified the map was accurate before editing ([screenshot](docs/screenshots/code0-1.png)) |
| 2 | Controller security and edge-case review | Flagged 7 issues, including partial `parseInt` pagination and untyped PATCH fields | Tested bodyless POST and `?page=2junk` with `curl.exe`; disproved the Express 4 500 claim | Fixed strict pagination and PATCH type checks; rejected 5 false or out-of-scope items ([screenshot](docs/screenshots/code0-2.png)) |
| 3 | End-to-end Overdue filter | Built the `$and` Mongo filter, 400 validation, UI selector and initial tests | Audited filter composition, checked `overdue=true` in the DevTools Network tab, fixed the Jest `beforeAll` timeout | Feature shipped; 30/30 tests and Vite build passing ([screenshot](docs/screenshots/code0-3.png)) |
| 4 | Edge-case integration tests | Added 6 Supertest tests without duplicating existing overdue coverage | Inspected assertions and the timeout hook; ran the full backend suite | 27 backend and 9 frontend tests passing ([screenshot](docs/screenshots/code0-4.png)) |
| 5 | Production, Docker and CI audit | Surfaced missing trust proxy, DB and fetch timeouts, and CI hardening gaps | Checked `.gitignore` for `.env`, re-ran all 36 tests and the Vite build; rejected the TLS-in-Compose and Vite proxy findings | Hardened `app.js`, `server.js`, `api.js`, `docker-compose.yml`, `nginx.conf` and `ci.yml`; CI + Docker smoke test passing ([screenshot](docs/screenshots/code0-5.png)) |

### Task 1: Architecture overview and `POST /api/incidents/:id/status` trace

- **Prompt I gave Code0:** "Explain the architecture and trace what happens when POST /api/incidents/:id/status is called, file by file."
- **What Code0 produced:** Mapped the full MERN architecture (React/Vite client, Express router/controller, pure `services/workflow.js`, Mongoose `Incident` model) and traced the status-transition request end to end across `IncidentDetail.jsx`, `api.js`, `App.jsx`, `app.js`, `routes/incidents.js`, `incidentController.js` and `workflow.js`, detailing validation (400/404/409), `acknowledgedAt` / `resolvedAt` timestamp updates, and embedded timeline events.
- **What I verified myself:** Manually read `app.js`, `routes/incidents.js`, `incidentController.js`, `workflow.js`, `IncidentDetail.jsx` and `api.js` line by line to confirm the 10 KB JSON limit, the status transition matrix (`open → investigating|resolved`, `investigating → open|resolved`, `resolved → open`), the 500-character message limit, and the timestamp update rules. I also checked `server/src/middleware/error.js` directly, since Code0 mentioned central error handling without detailing how errors are formatted.
- **What I changed or rejected:** No code changes were needed for this understanding task. Code0 initially failed to locate the repo when VS Code was opened on my parent user directory; I initialised git in the `incidentdesk` project root and reopened the workspace so it read the actual codebase cleanly.
- **Outcome:** Confirmed the full request/response lifecycle and verified there were no hallucinations in Code0's architectural map before making code changes.
- **Evidence:** [docs/screenshots/code0-1.png](docs/screenshots/code0-1.png)

### Task 2: Security and edge-case review of `incidentController.js`

- **Prompt I gave Code0:** "Review server/src/controllers/incidentController.js for edge cases, security problems, and missing validation. List issues by severity."
- **What Code0 produced:** Seven prioritised findings across `incidentController.js`, `routes/incidents.js` and `app.js`: (1) missing authentication/authorization, (2) `req.body` assumed to exist, causing 500s on bodyless requests, (3) SLA recalculated from `createdAt` on severity change, (4) `acknowledgedAt` preserved on reopen, (5) missing type validation on PATCH fields before mutation, (6) permissive CORS fallback when `CORS_ORIGIN` is unset, and (7) `parseInt` accepting partial strings like `2junk` for pagination.
- **What I verified myself:** Tested #2 and #7 directly against the running API using `curl.exe` and inspected `incidentController.js`. Confirmed #7: `?page=2junk&limit=5abc` returned `200 OK` with `page: 2`. Disproved #2: a bodyless `POST /api/incidents` returned `400 Validation failed` (not `500`) because Express 4's `express.json()` initialises `req.body` to `{}`.
- **What I changed or rejected:** I manually implemented #7 via a strict regex integer parser (parseIntParam) returning 400 on malformed pagination params, and I manually added #5 by enforcing string type checks in update before mutating the document (Code0 only audited and reported the issues). Rejected #2 (false positive under Express 4), #3 (SLA must stay anchored to `createdAt` so severity upgrades cannot reset a breaching SLA), #4 (preserving `acknowledgedAt` is intentional for MTTA and covered by tests), #1 (out of scope; documented under Known limitations) and #6 (local-dev fallback; `CORS_ORIGIN` is restricted in production).
- **Outcome:** Re-tested `?page=2junk&limit=5abc` (now returns `400 Invalid page parameter`) and confirmed all 20 backend tests pass.
- **Evidence:** [docs/screenshots/code0-2.png](docs/screenshots/code0-2.png)

### Task 3: Add "Overdue" filter (SLA breached and unresolved) end to end

- **Prompt I gave Code0:** "Add an 'Overdue' filter (SLA breached and not resolved) to the list endpoint and the UI."
- **What Code0 produced:** Proposed a scoped plan and implemented `overdue=true` filtering in `server/src/controllers/incidentController.js` (using `$and` with `slaDueAt < now` and `status != 'resolved'`, plus `400` validation for invalid values), added the Overdue selector in `client/src/App.jsx`, and added backend (`server/tests/incidents.test.js`) and frontend (`client/src/App.test.jsx`) tests.
- **What I verified myself:** Audited `incidentController.js` to confirm `$and` composes cleanly with `status`, `severity` and `q` without overwriting `filter.status`. Ran `npm test` in `server` (21/21 passing), `npm --prefix client test` (9/9 passing) and `npm --prefix client run build` (clean Vite bundle), and verified the `overdue=true` query and the empty `Overdue + Resolved` state in the browser DevTools Network tab.
- **What I changed or rejected:** Code0's own verification step timed out because `mongodb-memory-server` exceeded Jest's default 5s hook timeout while downloading the MongoDB binary. I updated `beforeAll(connect, 180000)` in `server/tests/incidents.test.js` so test runs and CI don't flake on a cold binary cache.
- **Outcome:** Full-stack Overdue filter working, with 30/30 tests passing and a clean production client build.
- **Evidence:** [docs/screenshots/code0-3.png](docs/screenshots/code0-3.png)

### Task 4: Backend integration tests for Task 2 and Task 3 edge cases

- **Prompt I gave Code0:** "Add backend integration tests in server/tests/incidents.test.js covering edge cases: malformed pagination params (like page=2junk), non-string fields on PATCH /api/incidents/:id, invalid overdue query param, overdue combined with status=resolved, and notes exceeding 500 characters."
- **What Code0 produced:** Added 6 new Supertest integration tests in `server/tests/incidents.test.js` covering malformed `page` / `limit` query params, non-string PATCH fields, `overdue=true` combined with `status=resolved`, and notes exceeding 500 characters. It correctly noted that the invalid `overdue` query case was already covered from Task 3.
- **What I verified myself:** Read the new test cases to confirm meaningful status-code and payload assertions, and verified that `beforeAll(connect, 180000)` remained intact. Ran the full backend suite (`cd server && npm test`), confirming all 27 tests pass (19 integration + 8 workflow unit tests).
- **What I changed or rejected:** No changes required. Code0 avoided duplicating the existing invalid-`overdue` test instead of blindly adding a redundant one.
- **Outcome:** Regression protection for all Task 2 validation fixes and Task 3 filter edge cases (36 passing tests across server and client).
- **Evidence:** [docs/screenshots/code0-4.png](docs/screenshots/code0-4.png)

### Task 5: Production, Docker and GitHub Actions CI readiness audit

- **Prompt I gave Code0:** "Review docker-compose.yml, .github/workflows, server/src/app.js, and client/vite.config.js for production deployment, Docker, and GitHub Actions CI issues (such as missing timeouts, hardcoded URLs, CORS/env misconfigurations, or security headers). List findings by priority without editing files yet."
- **What Code0 produced:** Prioritised findings (P0–P2) covering the Atlas credentials in `.env`, missing trust proxy for rate limiting behind proxies, missing MongoDB and client fetch timeouts, unbounded graceful shutdown, missing CI permissions / timeouts / concurrency and Mongo service healthcheck, Docker Compose lacking TLS, hardcoded `localhost:5000` in `vite.config.js`, and no CD step in CI.
- **What I verified myself:** Audited `.gitignore` (confirmed `server/.env` is ignored and never staged in Git) and inspected `ci.yml`, `server.js`, `app.js` and `client/src/api.js` before applying fixes. Re-ran the full backend (27/27) and frontend (9/9) test suites plus the Vite production build. Rotated the Atlas database password and verified server/.env via git check-ignore and git ls-files.
- **What I changed or rejected:** Implemented `app.set('trust proxy', 1)` in `app.js`, `serverSelectionTimeoutMS: 5000` plus a 10s shutdown exit guard in `server.js`, a 10s `AbortController` request timeout in `client/src/api.js`, and least-privilege permissions, concurrency, job `timeout-minutes` and a Mongo service healthcheck in `.github/workflows/ci.yml`. Rejected adding TLS to the local `docker-compose.yml` (it belongs at the cloud reverse proxy), rejected removing `localhost:5000` from `vite.config.js` (false positive: `server.proxy` is dev-only and excluded from production builds), and rejected adding CD credentials to CI (Render/Vercel auto-deploy from Git). Added an API healthcheck, service_healthy dependency, explicit CORS_ORIGIN, and pinned mongo:7.0 in docker-compose.yml; added proxy forwarding and static security headers in client/nginx.conf; and upgraded the CI docker job to a live /api/health smoke test.
- **Outcome:** All 36 tests pass, the production client bundle builds cleanly, and GitHub Actions CI passed end to end (commit `aae4848`), including the live Docker Compose `/api/health` smoke test.
- **Evidence:** [docs/screenshots/code0-5.png](docs/screenshots/code0-5.png)

## Known limitations

- No authentication or multi-tenancy
- Timeline events are embedded (fine for hundreds per incident, not unbounded)
- Offset pagination; cursor pagination would suit very large collections
- SLA is a fixed severity table, not configurable per team
- No real-time updates (refresh on action only)