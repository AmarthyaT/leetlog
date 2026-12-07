# LeetLog

Automated LeetCode revision cards. Accepted submissions are synced into the
database, summarized by Groq, and scheduled for review with FSRS.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
   It creates the tables, RLS policies, indexes, the profile-on-signup trigger,
   and the `updated_at` triggers.

3. Copy `.env.example` to `.env.local` and fill in the values:

   | Variable | Purpose |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (browser/session client) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server-only key used by cron jobs and webhooks |
   | `NEXT_PUBLIC_APP_URL` | Public app URL, used for the internal webhook call |
   | `CRON_SECRET` | Bearer secret for `/api/cron/*` and the generation webhook |
   | `GROQ_API_KEY` | Fallback Groq key when a user has not saved one |
   | `LEETCODE_SESSION` | Optional cookie that lets sync capture the code you submitted |
   | `LEETCODE_CSRF_TOKEN` | Optional `csrftoken` cookie, paired with the session |
   | `RESEND_API_KEY` | Resend API key for weekly digest emails |
   | `RESEND_FROM_EMAIL` | Verified sender address |

4. In Supabase Auth, enable the email provider. Add
   `http://localhost:3000/auth/callback` and your production
   `/auth/callback` URL to the allowed redirect URLs.

5. Start the app:

   ```bash
   npm run dev
   ```

## Usage

1. Sign up or sign in at `/login`.
2. Open `/settings`, enter your LeetCode username, and optionally add
   notification settings and a personal Groq key.
3. Sync your submissions. Signed-in users can press **Sync now** on the
   dashboard, which calls `POST /api/sync`. For the whole-system cron, use:

   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/sync
   ```

   On Vercel, `vercel.json` runs the sync once daily and the weekly digest once
   daily (the digest route only sends on each user's chosen day). This schedule
   is the free Hobby-tier limit — Hobby cron jobs cannot run hourly. Vercel
   automatically sends `Authorization: Bearer $CRON_SECRET` when the
   `CRON_SECRET` environment variable is set. Press **Sync now** whenever you
   want an immediate sync.

4. Review due cards at `/dashboard`. Cards stay hidden until you reveal them;
   press `Space` to reveal and `1`–`4` to rate. Each revealed card shows the code
   you actually submitted.
5. Open `/activity` for a GitHub-style heatmap of the last 12 weeks, a 7-day
   revision checklist (which solved problems you have revised and which are
   still pending), and per-problem review counts.

## Code capture

LeetCode does not include submission code in its public feed, and
`submissionDetails` returns `null` unless the request carries an authenticated
session. To include the code you wrote:

1. Sign in to leetcode.com.
2. DevTools → Application → Cookies → `https://leetcode.com`.
3. Copy the value of `LEETCODE_SESSION` (and `csrftoken` if present).
4. Open **Settings → Code capture**, paste the value, and press **Save session**.

The session is stored in an httpOnly cookie; browser JavaScript cannot read it.
Cards imported after that store their code automatically, and existing cards are
backfilled immediately. You can also configure it globally with
`LEETCODE_SESSION` / `LEETCODE_CSRF_TOKEN` environment variables, which take
precedence over the cookie.

### Full history

The public feed only exposes the latest 20 accepted submissions. With a session
configured, **Settings → Code capture → Import full history** pages through your
entire submission list and imports every solved problem (skipping SQL/pandas and
already-imported cards). Explanations are then generated one card at a time, so
Groq's per-minute rate limit is respected; a **Generate explanations** button
lets you resume if you close the tab midway.

## Notes

- LeetCode accepts SQL and pandas solutions, which would turn into useless
  revision cards for a DSA log. The sync skips those languages (and reports how
  many it skipped). Only programming-language submissions become cards.
- Sync is incremental and idempotent: progress is tracked with
  `profiles.last_submission_id`, so re-running it never duplicates cards.
  With a session configured, sync scans your authenticated submission history
  (not just the public 20) so a busy day cannot silently drop solves; without a
  session it falls back to the public feed.
- **Verify all solved** in Settings audits every solved problem LeetCode reports
  for your account (plus your last 400 submissions for language detection) and
  lists any DSA problem that has no card yet.
- LeetCode's public GraphQL endpoint rejects requests from some data-center IPs.
  If sync returns 403, move the sync job to a proxy/worker with a residential
  or allow-listed egress IP, or provide a proper `LEETCODE_COOKIE` if you add
  authenticated requests.
- `recentAcSubmissionList` does not include submission code, so the sync fetches
  `submissionDetails` separately. Cards are still created if that request fails.
- Activity tracking uses each card's `solve_date` (the LeetCode submission
  timestamp) plus `review_logs.reviewed_at`, so the weekly checklist reflects
  when you actually solved and revised a problem.
- The service-role key bypasses RLS. It must only be used in server-side cron and
  webhook code.
