# LeetLog

[![Live](https://img.shields.io/badge/live-leetlog--tau.vercel.app-5b57d9?style=flat-square)](https://leetlog-tau.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-14.2.35-black?style=flat-square&logo=next.js)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ecf8e?style=flat-square&logo=supabase)](https://supabase.com)
[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000000?style=flat-square&logo=vercel)](https://vercel.com)

**Live app: [https://leetlog-tau.vercel.app](https://leetlog-tau.vercel.app)**

LeetLog turns accepted LeetCode submissions into spaced-repetition revision cards. It imports the submissions you already solved, uses an LLM to summarise **the code you actually wrote**, and schedules each problem with FSRS so you revise exactly what you are about to forget.

> Solving a problem once is not the same as remembering it. LeetLog closes the loop between “Accepted” and “still know it three weeks later”.

---

## What it does

- **Imports your accepted submissions** from LeetCode’s GraphQL API. The public feed is the fallback; an authenticated session unlocks paginated history and submitted code.
- **Generates an “essence card”** for each problem with Groq: pattern tags, core intuition, what your code does, the optimal approach, complexity, gotchas, and a struggle assessment.
- **Schedules reviews with FSRS** — stability, difficulty, and retrievability decide the next due date from your 1–4 recall rating.
- **Tracks activity** with a 12-week heatmap, current and best streak, a weekly revision checklist, and per-problem review counts.
- **Sends a weekly digest** by email (Resend) or WhatsApp (CallMeBot) on the day each user chooses.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 14 App Router, React 18, TypeScript (strict) |
| Styling | Tailwind CSS, CSS variables, self-hosted Geist fonts |
| Database + auth | Supabase (Postgres, GoTrue, PostgREST, Row Level Security) |
| Scheduling | Custom FSRS-4.5-style scheduler with published default weights |
| LLM | Groq, `openai/gpt-oss-120b` (JSON mode, configurable via `GROQ_MODEL`) |
| Email / WhatsApp | Resend / CallMeBot |
| Hosting + cron | Vercel (GitHub integration; two daily cron jobs) |

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| V[Next.js on Vercel]
  V -->|Server Components + route handlers| S[(Supabase Postgres<br/>Auth + RLS)]
  V -->|GraphQL| L[LeetCode]
  V -->|JSON mode| G[Groq]
  V -->|weekly digest| R[Resend / CallMeBot]
  C[Vercel Cron] -->|Bearer CRON_SECRET| V
```

- The browser only holds the public Supabase anon key and an httpOnly LeetCode session cookie.
- Server Components read Postgres with the user’s cookie, so **RLS applies on every read**.
- Route handlers own every privileged operation: sync, review, code capture, coverage, full history, generation, rebuild, cron, and the internal webhook.
- The service-role key is server-only and is used by cron, digest, and the generation webhook.

## Project structure

```text
app/                  pages, layouts, and 11 API route handlers
components/           client islands and server-rendered UI
lib/                  LeetCode, sync, FSRS, activity, Groq, Supabase clients
supabase/             schema.sql, migrations, local Supabase config
middleware.ts         refreshes the Supabase session on every request
next.config.mjs       CSP and security headers
vercel.json           daily cron schedule
```

## Local development

### 1. Install

```bash
npm install
```

### 2. Create the database

Create a Supabase project, then run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor. It is idempotent and creates:

- `profiles`, `cards`, `review_logs`, `notification_logs`
- Row Level Security policies on every table
- indexes for the dashboard and activity queries
- the `auth.users → profiles` trigger and `updated_at` triggers

### 3. Configure authentication

In Supabase → Authentication → URL configuration:

- **Site URL:** `http://localhost:3000`
- **Redirect URLs:** add `http://localhost:3000/auth/callback`

Enable the email provider.

### 4. Set environment variables

Copy `.env.example` to `.env.local` and fill in the values. See the [environment table](#environment-variables).

### 5. Run

```bash
npm run dev
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Environment variables

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Anon key; RLS restricts it to the signed-in user |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server only | Bypasses RLS; used by cron, digest, and the webhook |
| `NEXT_PUBLIC_APP_URL` | Yes | Public | Deployment origin, used for the internal generation webhook |
| `CRON_SECRET` | Yes | Server only | Bearer secret for `/api/cron/*` and the generation webhook |
| `GROQ_API_KEY` | Yes | Server only | Fallback LLM key when a user has not saved their own |
| `GROQ_MODEL` | No | Server only | Model id; defaults to `openai/gpt-oss-120b` |
| `LEETCODE_SESSION` | No | Server only | Single-user fallback; the per-user cookie takes precedence |
| `LEETCODE_CSRF_TOKEN` | No | Server only | `csrftoken` paired with the fallback session |
| `RESEND_API_KEY` | No | Server only | Weekly digest email |
| `RESEND_FROM_EMAIL` | No | Server only | Verified sender address |

`SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `GROQ_API_KEY`, `LEETCODE_SESSION`, and `RESEND_API_KEY` must never be exposed with a `NEXT_PUBLIC_` prefix.

## Deployment (GitHub → Vercel)

Production is deployed from **`AmarthyaT/leetlog` → `main`** to the Vercel project **`leetlog`**. Every push to `main` triggers a production build; pull requests get preview deployments.

**Current production:** [https://leetlog-tau.vercel.app](https://leetlog-tau.vercel.app)

### Deploy your own copy

1. **Push the repo to GitHub.** Keep `main` as the production branch.
2. **Create the Supabase project** and run `supabase/schema.sql`.
3. **Add the production redirect URL** in Supabase Auth:
   `https://your-app.vercel.app/auth/callback`.
4. **Import the repository into Vercel.**
   - Framework preset: **Next.js** (auto-detected)
   - Root directory: `.`
   - Build command: `next build`
   - Install command: `npm install`
5. **Add the environment variables** from the table above in Vercel → Project Settings → Environment Variables. Set `NEXT_PUBLIC_APP_URL` to the production origin, for example `https://your-app.vercel.app` (no trailing slash). Use a long random value for `CRON_SECRET`.
6. **Deploy.** Vercel builds and aliases the deployment to your production domain.
7. **Verify the loop:** sign in → `/settings` → link your LeetCode username → **Sync now** → open a due card → reveal and rate it.

### Cron

[`vercel.json`](vercel.json) registers two jobs:

```json
{
  "crons": [
    { "path": "/api/cron/sync", "schedule": "0 6 * * *" },
    { "path": "/api/cron/weekly-digest", "schedule": "0 9 * * *" }
  ]
}
```

When `CRON_SECRET` is set in Vercel, cron requests include `Authorization: Bearer $CRON_SECRET`. The routes compare it with a timing-safe check and fail closed if the secret is missing.

Vercel Hobby allows **daily** cron jobs only. The sync therefore runs once at 06:00 UTC, and the digest route runs daily at 09:00 UTC but only sends to users whose chosen notification day matches the server’s weekday. Press **Sync now** for an immediate sync.

## API routes

All routes are same-origin JSON endpoints. “User” means a valid Supabase session; “internal” means `Authorization: Bearer $CRON_SECRET`.

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/sync` | User | Incremental sync for the signed-in profile |
| `POST /api/review` | User | Record a 1–4 rating, update FSRS state, insert a review log |
| `GET/POST /api/leetcode-session` | User | Report, store, or clear the code-capture session |
| `GET /api/cards/coverage` | User + session | Compare LeetCode’s solved list with the user’s cards |
| `POST /api/cards/backfill-history` | User + session | Import one page of authenticated submission history |
| `GET/POST /api/cards/backfill-code` | User | Count or fetch missing submitted code |
| `GET/POST /api/cards/generate-pending` | User | Count or generate one pending card |
| `GET/POST /api/cards/rebuild` | User | Regenerate a ready card from its stored code |
| `GET /api/cron/sync` | Internal | Daily sync for all profiles |
| `GET /api/cron/weekly-digest` | Internal | Send the digest to users scheduled for today |
| `POST /api/webhooks/generate-card` | Internal | Generate one card by id |

## Code capture

LeetCode does not include submission code in its public feed, and `submissionDetails` returns `null` unless the request carries an authenticated session. To capture the code you wrote:

1. Sign in to [leetcode.com](https://leetcode.com).
2. Open DevTools → Application → Cookies → `https://leetcode.com`.
3. Copy the value of `LEETCODE_SESSION` (and `csrftoken` if present).
4. In LeetLog, open **Settings → Code capture**, paste the value, and press **Save session**.

The session is stored in an **httpOnly** cookie, so browser JavaScript cannot read it. Cards imported after that store their code automatically, and existing cards can be backfilled. The per-user cookie **takes precedence** over the `LEETCODE_SESSION` environment variable; the env fallback is intended for a single-user deployment and should normally be left unset when multiple people use the app.

### Full history

The public feed only exposes the latest 20 accepted submissions. With a session configured, **Settings → Code capture → Import full history** pages through the entire submission list and imports solved problems, skipping SQL/pandas and cards that already exist. Explanations are generated one card at a time so Groq’s per-minute limit is respected; **Generate explanations** resumes if you close the tab midway.

## Data and security

- **RLS on every table.** A row is visible and writable only when its owner column equals `auth.uid()`. `review_logs` also checks that the referenced card belongs to the same user.
- **Two layers of authorisation.** Routes call `getUser()` and filter by `user_id` explicitly; the database enforces the same rule if a filter is ever missed.
- **Session ownership.** Coverage, full history, and sync verify that the LeetCode session belongs to the linked username before reading history. A mismatched session returns `403`.
- **Secret isolation.** The service-role key, Groq key, Resend key, and `CRON_SECRET` are only imported by server modules and never shipped to the browser.
- **Security headers.** `next.config.mjs` sets CSP, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy, and COOP.

## Notes and limitations

- Sync is **incremental and idempotent**. `profiles.last_submission_id` is the watermark; `UNIQUE (user_id, problem_id)` plus an upsert makes re-running safe. The marker only advances when the scan is complete and no import failed.
- LeetCode accepts SQL and pandas solutions, which would be noise in a DSA log. The sync skips those languages and reports how many it skipped.
- LeetCode’s public GraphQL endpoint rejects some data-centre IP ranges. If sync returns `403`, use the public-feed fallback or run the sync from an allow-listed egress IP. The on-demand **Sync now** from a user’s own network is the reliable path.
- Generation is paced rather than queued: one card per request with a short delay, plus 429 backoff. This fits the free tier but means a large first import takes time.
- Vercel Hobby’s 60-second function limit shapes the caps: 30 imports per sync, 5 per full-history page, 30 code backfills per request, one generation per request.
- The digest day is evaluated using the server’s date (UTC on Vercel), so a user near midnight may receive it on a different local day.
- There is no automated test suite yet. The next step is Vitest for the pure functions (FSRS, activity, sync filtering) and a Playwright smoke test for sign-in → sync → review.

## License

Personal project. Not affiliated with LeetCode.
