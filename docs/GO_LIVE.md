# Go-Live Checklist

Revenue Radar is split into two deployables:

- Backend: Heroku, Express, MongoDB, sessions, SendGrid, scheduler.
- Frontend: Cloudflare Pages, Vite SPA.

Use this checklist when preparing a production launch.

## Backend Environment

Set these Heroku config vars before first deploy:

- `NODE_ENV=production`
- `MONGODB_URI=<production Mongo connection string>`
- `CLIENT_ORIGIN=https://<frontend-domain>`
- `PUBLIC_APP_URL=https://<frontend-domain>`
- `SESSION_SECRET=<32+ character random secret>`
- `COOKIE_DOMAIN=` unless the API and app share a parent domain.
- `SENDGRID_API_KEY=<SendGrid API key>`
- `SENDGRID_FROM=<verified sender, e.g. alerts@yourdomain.com>`
- `EMAIL_DISABLED=false`
- `OPENAI_API_KEY=<OpenAI key>` if AI features should run.
- `AI_DISABLED=false` once AI is ready for production.
- `NWS_USER_AGENT=RevenueRadar/1.0 (<support-or-ops-email>)`
- `AUTO_INDEX=false`
- `LOG_LEVEL=info`

Optional:

- `EMAIL_LOGO_URL=<public image URL>`
- `EMAIL_SUPPORT_ADDRESS=<support email>`
- `AI_DAILY_TOKEN_CAP=<daily token cap>`
- `AI_PERSIST_TRACES=true` if Mongo-backed AI call history is useful.

## SendGrid

Before enabling email:

- Verify the sender domain in SendGrid.
- Add DKIM records.
- Add or confirm SPF.
- Add DMARC, at least `p=none` for launch visibility.
- Set `SENDGRID_FROM` to an address on the verified domain.
- Send one password-reset email and one `demo-signal` dispatch in staging.

## MongoDB

Run once per release:

```sh
npm run db:sync-indexes:prod
```

Run once before the first production dispatcher run:

```sh
npm run seed
```

The seed creates/updates the registered mailers and applies `isPublic` so the
public catalog only shows launch-ready signals.

## Heroku Scheduler

Build first:

```sh
npm run build
```

Scheduler command:

```sh
npm run signals:run:prod
```

Recommended interval for launch: every 10 or 15 minutes. The Mongo-backed lock
prevents overlapping runs, and each mailer still respects its own cadence.

## Cloudflare Pages

Set frontend env:

- `VITE_API_URL=https://<api-domain>/api`

Build command:

```sh
npm install && npm run build
```

Output directory: `dist`. Root directory: `frontend`.

Confirm:

- `/`
- `/mailers`
- `/discover`
- `/login`
- `/privacy`
- `/terms`

## DNS

Recommended:

- `app.<domain>` or apex -> Cloudflare Pages.
- `api.<domain>` -> Heroku backend.
- SendGrid DKIM/SPF/DMARC on the sending domain.

## Smoke Test

After deploy:

1. Open `/api/health/live` and `/api/health/ready`.
2. Register a test account.
3. Turn on `Hail Alerts` or `Freeze Warnings`.
4. Turn on `/subscribe/demo-signal` directly for an end-to-end email canary.
5. Run the scheduler once.
6. Confirm logs show evaluated subscriptions and no repeated upstream failures.
7. Confirm alert email links return to `/dashboard`.
