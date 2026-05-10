# Revenue Radar

**Know when local customers are most likely to need you.**

Revenue Radar is a signal-driven mailer platform for the trades. Roofers,
plumbers, HVAC, electricians, landscapers, and other trade businesses pick
their service area and the signals they care about; the backend evaluates
those signals on a cadence and delivers alert emails the moment something
fires nearby — hail alerts for roofers, freeze warnings for plumbers, and
more added one signal at a time. A public website lets visitors browse the
catalog; authenticated users configure and manage their alerts.

> **Brand identity** lives in `src/config/brand.ts` (canonical) and
> `frontend/src/config/brand.ts` (mirror). Change the values there and every
> surface — emails, page titles, top bar, hero copy, log service tag —
> follows.
>
> Production launch steps live in [`docs/GO_LIVE.md`](docs/GO_LIVE.md).

## Project shape

This is a **backend project at the repo root**, with the frontend SPA living in
`./frontend` as a self-contained subfolder. The two are **not** combined into a
single runtime — they're separate deployables that talk over HTTPS with CORS +
cookies.

```
revenue-radar/              # ← project root IS the backend (Express + TS + Mongoose)
├── package.json
├── tsconfig.json
├── tsconfig.build.json
├── vitest.config.ts
├── Procfile                # web + release phase for Heroku
├── .env / .env.example
├── src/
│   ├── config/             session, helmet, env, logger, brand
│   │   └── emails/         sgMail init + design system + transactional templates
│   ├── db/                 connectDatabase, syncAllIndexes
│   ├── middleware/         auth, errors (HttpError + codes), rate limits, pagination, asyncHandler
│   ├── models/             User, Mailer (+ vertical.ts), MailerDraft, Subscription
│   ├── routes/             health, auth, mailers, subscriptions, recommendations, admin
│   ├── services/           auth, mailers, subscriptions, dispatcher, dispatcherLock, passwordPolicy
│   │   ├── ai/             runChat, openaiClient, budget, tracing, mailerRecommender, mailerDesigner, emailEnricher
│   │   └── signals/        types, configSchemas, registry, definitions/* (one file per signal)
│   ├── scripts/            seedMailers, runSignals, syncIndexes
│   ├── __tests__/helpers/  buildTestApp (supertest harness)
│   ├── app.ts
│   └── index.ts
└── frontend/               # ← context subfolder; deploys separately to Cloudflare Pages
    ├── package.json
    ├── vite.config.ts
    ├── public/_redirects   # SPA fallback for Cloudflare Pages
    └── src/
        ├── api/            client, auth, health, mailers, subscriptions, recommendations, admin
        ├── auth/           AuthProvider, route guards, useAuthGate ("valet")
        ├── components/     ErrorBoundary + ui/, layout/, mailers/, subscriptions/
        ├── pages/          Landing, Discover, MailersCatalog, Login, Register, Dashboard, Account,
        │                   Subscribe, Forgot/ResetPassword, NotFound, admin/MailerDesigner
        ├── theme/          ThemeProvider, ThemeToggle (light / dark / plum)
        ├── toast/          ToastProvider, useToast (modular global toasts)
        ├── lib/            copy, signalPresentation, subscriptionFormat
        ├── App.tsx
        └── main.tsx
```

### Why this shape (and not a `backend/` + `frontend/` monorepo)

The backend is the deliverable. The frontend lives in the same git repo so
it's available as IDE/AI context, but it has its own `package.json`,
`node_modules`, build, and deploy target. Concretely:

- `git push heroku main` from the repo root just deploys the backend — no
  subtree push, no monorepo buildpack, no path tricks.
- `.env` at the repo root is the backend's `.env`, picked up by `dotenv` from
  the backend's working directory (which _is_ the repo root).
- Cloudflare Pages targets the `frontend/` subdirectory and builds it
  independently.
- Convenience scripts (`npm run dev:web`, `npm run install:web`,
  `npm run dev:all`) call into `frontend/` for ergonomics, but never share
  package state with it.

## 1. Prereqs

- Node `>=18.18` (`.node-version` pins 20.18.0 for both Heroku and Cloudflare Pages)
- A MongoDB connection string (Atlas in prod; Atlas dev or local mongo in dev)
- Optional: SendGrid API key for password-reset / signal-alert emails (omit in dev — sending is skipped without crashing)

## 2. Install

```bash
npm install                # backend deps
npm run install:web        # frontend deps
# or both at once:
npm run install:all
```

## 3. Configure env

```bash
cp .env.example .env                    # backend env (in repo root)
cp frontend/.env.example frontend/.env  # frontend env
```

Fill in `MONGODB_URI`, `SESSION_SECRET`, etc. See `.env.example` for the full list.

## 4. Local development — two patterns for the frontend

### A) Vite proxy (single origin in the browser)

In `frontend/.env`:

```
VITE_API_URL=
VITE_DEV_PROXY_TARGET=http://localhost:4000
```

Vite forwards `/api/*` → `http://localhost:4000/api/*`. The browser only sees
one origin (`http://localhost:5173`), so cookies "just work" without CORS
headaches.

### B) Cross-origin (mirrors production)

In `frontend/.env`:

```
VITE_API_URL=http://localhost:4000/api
```

The browser hits the API at a different origin. The backend must allow it via
`CLIENT_ORIGIN=http://localhost:5173` and `credentials: true`. Same shape as
production.

### Run

```bash
npm run dev          # backend on :4000
npm run dev:web      # frontend on :5173 (in another terminal)
# or both at once via concurrently:
npm run dev:all
```

Seed the catalog after the DB is up:

```bash
npm run seed
```

## 5. Foundation / observability

- **Env validation** — `src/config/env.ts` parses `process.env` through a zod
  schema at startup. In production, `SESSION_SECRET` (≥32 chars), `MONGODB_URI`,
  and `CLIENT_ORIGIN` are required; the process exits with a clear error if
  anything's missing or malformed.
- **Structured logging** — `pino` (JSON in prod, pretty in dev). Every request
  gets an `x-request-id` header (echoed back to clients, threaded into the
  per-request logger). Cookies, auth headers, and password fields are auto-redacted.
- **Health endpoints**:
  - `GET /api/health/live` — process liveness (cheap)
  - `GET /api/health/ready` — readiness, returns 503 if Mongo isn't connected
  - `GET /api/health` — combined snapshot
- **Error envelope** — all error responses are `{ error, code, details? }` where
  `code` is a stable string (`unauthorized`, `validation_failed`, `not_found`, …).
  Frontend `ApiError` carries the code through.
- **Graceful shutdown** — SIGINT/SIGTERM closes the HTTP server first, then
  Mongo, with a 10-second hard cap. `unhandledRejection` is logged;
  `uncaughtException` is logged at fatal and the process exits.
- **DB lifecycle** — `mongoose.set('autoIndex', AUTO_INDEX)` so dev rebuilds
  indexes automatically and prod doesn't (run `npm run db:sync-indexes` during
  release phase — wired up in the `Procfile`).
- **Tests** — Vitest on both sides. `npm test` runs backend, `npm run test:web`
  runs frontend (also exposed as `npm test` inside `frontend/`). Backend covers
  middleware, models, services, routes (supertest) and AI/email architecture
  guardrails; frontend covers domain helpers and UI primitives via React
  Testing Library + jest-dom.
- **Formatting & linting** — Prettier (root `.prettierrc.json`) plus ESLint
  flat configs (`eslint.config.mjs` at the root and inside `frontend/`).
  Backend uses `typescript-eslint`; frontend adds `eslint-plugin-react`,
  `react-hooks`, and `jsx-a11y`. Both sides expose `npm run format`,
  `format:check`, `lint`, and `lint:fix`. The root also exposes
  `npm run check` (format check + lint + typecheck + test) and
  `npm run check:all` (both packages).
- **CI** — `.github/workflows/ci.yml` runs format check + lint + typecheck +
  test + build for both the backend (at root) and the frontend (in
  `./frontend`) in parallel on every push and PR.

## 6. Auth model — "valet mode"

Auth is **secondary**. The site is fully browseable as a guest. The auth gate
only triggers when a visitor tries to take a gated action (e.g. sign up for a
mailer). On the frontend, `useAuthGate().run('/subscribe/<id>')`:

1. authenticated → navigate straight to the destination.
2. guest → bounce to `/login?next=/subscribe/<id>`. After login (or
   registration) the page reads `next` and resumes the original action.

Open routes: `/`, `/discover`, `/mailers`, `/login`, `/register`, `/forgot-password`, `/reset-password`.
Gated routes: `/dashboard`, `/account`, `/subscribe/:mailerId`.
Admin-only: `/admin/mailers/designer`.

## 7. Product model — the signal engine

The website is mostly a thin shop window. The actual product is a set of
**signal-driven mailers** sold to verticals — hail alerts for roofers, freeze
warnings for plumbers, and more added one signal at a time.

The catalog ships today with three signals:

- `mock` — deterministic in-process signal used for development, smoke
  tests, and demos. Stays in production code on purpose: it's the one
  signal that exercises the full dispatcher → email pipeline without any
  upstream dependency.
- `hail` — targets roofers; will fire when hail at or above the user's
  stone-size threshold drops in any of their watched ZIPs. Provider is
  wired but the upstream (NOAA Storm Events / NWS) is intentionally not
  yet connected — it's a one-file change inside `definitions/hail.ts`.
- `freeze` — targets plumbers; will fire when temperatures in any of the
  user's watched ZIPs are forecast to drop below the user-set threshold
  for at least the user-set duration. Same wiring story as hail; replace
  `evaluate()` in `definitions/freeze.ts` with an NWS forecast fetch.

### Signal definitions — the single source of truth

Every signal lives in **one file** under
`src/services/signals/definitions/<type>.ts`. That file owns the stable
type literal, the per-subscription Zod schema, the provider
implementation, and the seed catalog metadata for the mailer.

```
src/services/signals/definitions/
├── _shared.ts        ← atoms reused by every signal (e.g. serviceAreaZipsSchema)
├── types.ts          ← SignalDefinition<TType, TConfig> interface
├── index.ts          ← SIGNAL_DEFINITIONS tuple + SIGNAL_TYPES + SignalType
├── mock.ts           ← deterministic dev/demo signal (full implementation)
├── hail.ts           ← roofers (config + provider + catalog; upstream TODO)
└── freeze.ts         ← plumbers (config + provider + catalog; upstream TODO)
```

`Mailer.SIGNAL_TYPES`, the `configSchemas` lookup the validator uses,
the provider registry the dispatcher uses, and the seed catalog all
**derive from `SIGNAL_DEFINITIONS`** — there is no parallel registry
to keep in sync. Adding signal #4 is a one-file change on the backend.

### Adding a new signal

Backend:

1. Create `src/services/signals/definitions/<type>.ts` exporting a
   `SignalDefinition<'<type>', YourConfig>`. The mock / hail / freeze
   files are templates.
2. Add it to the `SIGNAL_DEFINITIONS` tuple in
   `definitions/index.ts`. That's the only registration step.

Frontend:

3. Add the literal to the `SignalType` union in
   `frontend/src/api/mailers.ts`.
4. Add an entry in `signalPresentation.ts` (icon, category, audience).
5. Add a threshold formatter in `subscriptionFormat.ts`.
6. Add form fields in `SubscriptionConfigForm.tsx` and a preview branch
   in `EmailPreview.tsx`. Both files are organized so each signal lives
   in its own block.

Run `npm run seed` to upsert the new mailer into the catalog (any
mailer whose slug isn't in `SIGNAL_DEFINITIONS` is automatically
deactivated, so the catalog always matches the source of truth).

### Engine pieces

- **Mailer** (`src/models/Mailer.ts`) — a product in the catalog. Each
  mailer is tied to one `signalType` (re-exported from
  `services/signals/definitions`) and a `cadenceMinutes`.
- **Subscription** (`src/models/Subscription.ts`) — a `(user, mailer,
config)` row. The `config` is validated at write time against the
  signal definition's `configSchema`.
- **Signal providers** (`SignalDefinition.provider`) — one per signal
  type. Each provider implements `evaluate(ctx)` and returns
  `{ fired: false }` or `{ fired: true, title, summary, details }`.
- **Dispatcher** (`src/services/dispatcher.ts`) — `runOnce()` walks
  active subscriptions whose `lastEvaluatedAt` is older than the
  mailer's cadence, calls the registered provider, and on `fired: true`
  sends an email via `sendSignalAlertEmail` from `src/config/emails/`.
  `runScheduled()` is the scheduler-safe wrapper that adds a
  single-flight lock so two runs cannot overlap.
- **Lock** (`src/services/dispatcherLock.ts`) — Mongo-backed advisory
  lock held by whichever runner enters `runScheduled` first. A stale
  lock from a crashed run is reclaimable after 15 minutes, so a wedged
  dyno can never permanently block future ticks.

### Cron via Heroku Scheduler

The scheduler path is intentionally external. The web dyno is never blocked
by signal evaluation — Heroku Scheduler launches a one-off dyno, runs
`npm run signals:run:prod`, and exits.

1. Add the addon (free, but requires a verified account):

   ```bash
   heroku addons:create scheduler:standard
   heroku addons:open scheduler
   ```

2. Add a job in the Scheduler dashboard:
   - **Schedule:** Every 10 minutes (smallest available)
   - **Run command:** `npm run signals:run:prod`
   - **Dyno size:** Standard-1X is plenty

3. Verify after the first tick:

   ```bash
   heroku logs --tail --dyno scheduler
   ```

   A successful run emits a structured `[dispatcher] done` line with
   `evaluated`, `fired`, `delivered`, `errors`, `skipped`, `durationMs`,
   `holderId`, and `acquired: true`.

   If a previous run is still in-flight, the next tick logs
   `[dispatcher] skipped — another run holds the lock` and exits 0 — that's
   the expected outcome of an overlap, not a failure.

### Manual & ad-hoc runs

```bash
# Local dev (tsx, against dev Mongo)
npm run signals:run

# Filter to one signal / one mailer for debugging
npm run signals:run -- --signal=mock --mailer=demo-signal --limit=5

# Production one-off (compiled, on a Heroku one-off dyno)
heroku run npm run signals:run:prod

# Or hit the admin "fire now" route (requires User.role='admin'):
curl -X POST -H 'Content-Type: application/json' \
  --cookie "$SESSION_COOKIE" \
  -d '{"limit": 50}' \
  https://your-api.herokuapp.com/api/admin/dispatcher/run
```

The admin route and the Scheduler share the same lock: you cannot
double-fire by triggering both simultaneously. If the lock is held the
admin route returns `409 Conflict` with `code: 'conflict'` and the
current `holderId` in `details`.

## 8. Email layer — `src/config/emails/`

All transactional email lives under one tree. It is structured so that
SendGrid is initialized exactly once, every template renders with the same
brand chrome, and feature code can never accidentally couple itself to
SendGrid or to template internals.

```
src/config/emails/
├── index.ts              ← THE only path the rest of the app imports from
├── base.ts               ← sgMail.setApiKey + EmailTemplatesConfig + chrome + shared style constants
├── architecture.test.ts  ← enforces the import rule in CI
├── base.test.ts          ← unit tests for the chrome helpers
├── auth/
│   ├── authEmails.ts     ← sendPasswordResetEmail, sendWelcomeEmail
│   └── index.ts
└── signals/
    ├── signalEmails.ts   ← sendSignalAlertEmail
    └── index.ts
```

### Import rule

Services, controllers, routes, workers, and scripts use **the public barrel
only**. They never import `base.ts`, individual `*Emails.ts` files, or
`@sendgrid/mail`.

```ts
// GOOD
import { sendWelcomeEmail, sendPasswordResetEmail } from '../config/emails';

// BAD — reaches into internals; will fail the architecture test
import { sendMail } from '../config/emails/base';
import { sendWelcomeEmail } from '../config/emails/auth/authEmails';
import sgMail from '@sendgrid/mail';
```

`src/config/emails/architecture.test.ts` walks the whole `src/` tree on
every test run and fails CI if either rule is violated.

### Adding a new transactional email

1. Pick a domain folder (`auth/`, `signals/`, or create `organization/`,
   `billing/`, …).
2. Add `<domain>Emails.ts` exporting `sendXxxEmail(input)`. Build only the
   unique body HTML; pass it to `wrapEmailHtml({ bodyHtml, preheader, title })`.
   Reuse `linkButtonStyle`, `mutedTextStyle`, `eyebrowStyle`,
   `headingStyle`, `codeBlockStyle`, `dividerStyle` from `base.ts` for any
   visual atom that more than one email uses — never duplicate `style="..."`.
3. Re-export from the domain's `index.ts`. The top-level barrel already
   includes every domain via `export * from './<domain>';`.
4. Optional: add a render test in `<domain>Emails.test.ts` that asserts the
   resulting HTML contains the expected chrome and call-to-action.

### Rebranding

Change values in `emailTemplatesConfig` (in `base.ts`) — colors, fonts,
spacing, border radius, logo URL, support email — and every email updates
in lockstep on the next deploy. No template files need to be touched.

## 9. Production deploy

### Backend → Heroku (root of the repo)

Required config vars:

```
NODE_ENV=production
PORT=                            # provided by Heroku
MONGODB_URI=...
SESSION_SECRET=...               # 32+ chars; openssl rand -hex 32
CLIENT_ORIGIN=https://your-frontend.pages.dev
PUBLIC_APP_URL=https://your-frontend.pages.dev
COOKIE_DOMAIN=                   # only when sharing a parent domain
SENDGRID_API_KEY=
SENDGRID_FROM=no-reply@yourdomain.com
AUTO_INDEX=false                 # release phase syncs indexes
LOG_LEVEL=info
```

The backend sets `app.set('trust proxy', 1)` and emits secure cookies
(`Secure`, `SameSite=None`) when `NODE_ENV=production` so cross-site cookies
work between the Cloudflare Pages frontend and the Heroku API.

The `Procfile` declares both a `web` and a `release` phase:

```
web: npm start
release: npm run release       # syncs Mongo indexes on every deploy
```

Deploy:

```bash
heroku create your-api
heroku addons:create heroku-postgresql  # not used; this is mongo via Atlas
heroku config:set NODE_ENV=production MONGODB_URI=... SESSION_SECRET=... CLIENT_ORIGIN=...
git push heroku main           # ← straightforward; no subtree, no path tricks
```

### Frontend → Cloudflare Pages

- **Build command:** `npm install && npm run build`
- **Build directory (root):** `frontend`
- **Output directory:** `dist`
- **Env var:** `VITE_API_URL=https://your-backend.herokuapp.com/api`

Cloudflare serves static assets from the edge. The SPA calls the Heroku API
directly with `credentials: 'include'`. `frontend/public/_redirects` ensures
SPA routes survive hard refresh.

### Cookie / CORS notes for cross-site auth

- `CLIENT_ORIGIN` on the backend must **exactly** match the frontend origin
  (scheme + host + port). No trailing slash.
- Cookies are `httpOnly`, `SameSite=None`, `Secure` in production. Browsers
  refuse `SameSite=None` without `Secure`, so the API **must** be HTTPS in
  prod.
- If your frontend and backend share a parent domain (e.g. `app.example.com` +
  `api.example.com`), set `COOKIE_DOMAIN=.example.com` and the cookie will
  downgrade naturally to `SameSite=Lax`.

## 10. AI surfaces — `src/services/ai/`

The product has four AI surfaces, all backed by the same foundation
layer at `src/services/ai/`. Adding a new AI feature means picking an
`AIFeature` tag and calling `runChat` from the public barrel
(`src/services/ai`). Reaching past the barrel — or importing
`openai` from anywhere other than `runChat.ts` / `openaiClient.ts` —
is blocked by `src/services/ai/architecture.test.ts`.

### Foundation primitives

- `runChat({ feature, system, messages, tools?, terminatorTools? })` —
  the single entry point. Handles AI kill-switch, daily token budget,
  the tool-using loop with a max-iteration cap, and structured tracing.
  Returns a typed `AIRunResult` whose `stop.kind` is one of
  `'message' | 'proposed' | 'max_iterations' | 'budget_exceeded' | 'disabled' | 'error'`
  so callers branch cleanly without try/catch ladders.
- `chargeTokens(feature, tokens)` / `readBudgetSnapshot()` — Mongo-backed
  daily cap (`AI_DAILY_TOKEN_CAP`). Shared across all dynos and the
  scheduler so a runaway loop on one process can't drain the cap on
  another.
- `recordTrace(...)` — pino-logged on every call; optional Mongo
  persistence behind `AI_PERSIST_TRACES=true` (collection `ai_calls`).

### Env vars (see `.env.example`)

| Var                  | Default        | Purpose                                       |
| -------------------- | -------------- | --------------------------------------------- |
| `OPENAI_API_KEY`     | `''`           | Enables AI. Empty = every feature falls back. |
| `OPENAI_MODEL`       | `gpt-4.1-mini` | Default model for every call.                 |
| `AI_DISABLED`        | `false`        | Hard kill-switch. Wins over `OPENAI_API_KEY`. |
| `AI_DAILY_TOKEN_CAP` | `2_000_000`    | Daily process-shared token cap.               |
| `AI_PERSIST_TRACES`  | `false`        | Write each call to `ai_calls` for analytics.  |

### Surface 1 — AI email body enrichment

In `src/services/dispatcher.ts`, every fired evaluation passes through
`enrichSignalEmail(...)` before `sendSignalAlertEmail(...)`. The model
rewrites the provider's `summary` into trade-aware operator copy, but
the title and the `evaluation.details` numeric fields stay untouched
so factual claims always come from the provider. On any failure
(disabled, budget, validation, timeout) the dispatcher falls back to
the provider's original copy. Per-mailer opt-out: set
`Mailer.aiEnrichmentEnabled = false`.

### Surface 2 — Mailer recommender (`POST /api/recommendations`)

Public, top-of-funnel agent loop. The visitor describes their trade
(and optionally ZIPs / freeText) on `/discover`. The agent calls
`list_active_mailers` / `lookup_mailer_by_slug` against the live
catalog, then commits via the terminator tool `propose_recommendation`.
Slugs are validated against the catalog before we return — the model
cannot hallucinate a recommendation. Falls back to a static
"popular mailers" list when AI is unavailable; UI shows a small badge
to differentiate AI-picked vs popular.

The route is rate-limited via `aiPublicLimiter` (10/min/IP), in
addition to the global `apiLimiter` and the daily token cap.

### Surface 3 — AI signal providers (future)

Signal providers can mix deterministic data (NOAA, NWS, permit feeds,
…) with an LLM scoring/relevance step. The pattern is:

1. The provider's `evaluate(ctx)` fetches items from an upstream.
2. Each item is scored against the subscription's `config` via
   `runChat` (with `feature` tagged for budget attribution).
3. Items above `config.minScore` fire one alert per item.

We don't ship an LLM-backed signal in the catalog today — the two
shipped signals (`hail`, `freeze`) are deterministic. When we ship
the first AI signal it will live in
`src/services/signals/definitions/<type>.ts` like the others; only
the provider's `evaluate(ctx)` body changes.

### Surface 4 — Mailer designer (admin)

Admin-only multi-turn agent at `POST /api/admin/mailers/draft`. Tools:
`list_signal_types`, `lookup_similar_mailers`, `propose_config_schema`,
`draft_catalog_copy`, and the terminator `submit_mailer_draft`. The
agent's output is persisted to the **`MailerDraft`** collection — never
to the live `Mailer` catalog. An admin reviews each draft on
`/admin/mailers/designer` and explicitly clicks "Promote" to create the
real `Mailer` row (slug-clash check + signal-type re-validation
enforced at promote time).

### Operational endpoints

- `GET  /api/admin/ai/budget` — current daily token spend.
- `POST /api/admin/mailers/draft` — design a new draft.
- `GET  /api/admin/mailers/drafts` — list drafts.
- `POST /api/admin/mailers/drafts/:id/promote` — turn draft into Mailer.
- `POST /api/admin/mailers/drafts/:id/discard` — soft-discard.

### Streaming chat surfaces (follow-up)

The plan treats SSE streaming as optional for v1. Both the recommender
and the designer ship as one-shot calls today and feel responsive at
~1-3s. To add streaming later:

- Backend: switch the route to `Content-Type: text/event-stream` and
  forward `runChat`'s tool-call trace as SSE events. `runChat` would
  need a small `onStep` hook (today it returns once at the end).
- Frontend: replace `apiRequest` with `EventSource` in
  `frontend/src/api/recommendations.ts` and the designer page's
  submit handler.

### Architecture guardrails

`src/services/ai/architecture.test.ts` enforces:

1. Only `runChat.ts` and `openaiClient.ts` import from the `openai`
   package.
2. Feature code outside `src/services/ai/` consumes only the public
   barrel (`src/services/ai`), never an internal module.

Add a new AI feature → add it to the public barrel, tag it in
`AIFeature`, ship a unit test against a mocked `runChat`. The
architecture test catches drift in CI.
