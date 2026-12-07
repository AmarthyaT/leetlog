import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatDistanceToNow, startOfDay, subDays } from 'date-fns';
import { ArrowRight, CalendarClock, Code2, Flame, Layers, ListTodo } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getDueCards } from '@/lib/fsrs';
import {
  buildActivity,
  getReviewStreak,
  getWeekProblems,
  type ReviewLogLite,
} from '@/lib/activity';
import { ReviewDeck } from '@/components/ReviewDeck';
import { TopNav } from '@/components/TopNav';
import { SyncButton } from '@/components/SyncButton';
import { WeekStrip } from '@/components/WeekStrip';
import { WeeklyChecklist } from '@/components/WeeklyChecklist';
import type { CardRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const startOfToday = startOfDay(new Date());
  const weekStart = startOfDay(subDays(new Date(), 6));

  const [
    { data: cards, error },
    { data: profile },
    { count: reviewedToday },
    { data: weekLogs },
    { count: missingCode },
  ] = await Promise.all([
    supabase
      .from('cards')
      .select('*')
      .eq('user_id', user.id)
      .eq('card_status', 'ready')
      .order('due_date', { ascending: true }),
    supabase
      .from('profiles')
      .select('leetcode_username, last_sync_at')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('review_logs')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('reviewed_at', startOfToday.toISOString()),
    supabase
      .from('review_logs')
      .select('card_id, reviewed_at')
      .eq('user_id', user.id)
      .gte('reviewed_at', weekStart.toISOString()),
    supabase
      .from('cards')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('card_status', 'ready')
      .is('submitted_code', null),
  ]);

  const allCards = (cards ?? []) as CardRecord[];
  const reviewLogs = (weekLogs ?? []) as ReviewLogLite[];

  const dueCards = getDueCards(allCards);
  const upcoming = allCards
    .filter((card) => new Date(card.due_date).getTime() > Date.now())
    .slice(0, 3);

  const weekDays = buildActivity(allCards, reviewLogs, 7);
  const weekProblems = getWeekProblems(allCards, reviewLogs, 7);
  const streak = getReviewStreak(weekDays);
  const weekSolved = weekProblems.filter((problem) => problem.solvedThisWeek).length;
  const weekRevised = weekProblems.filter((problem) => problem.reviewCount > 0).length;

  const syncLabel = profile?.last_sync_at
    ? 'Last synced ' + formatDistanceToNow(new Date(profile.last_sync_at)) + ' ago'
    : 'Never synced';

  return (
    <>
      <TopNav email={user.email} active="dashboard" />

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label">Today</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-[34px]">
              Review queue
            </h1>
            <p className="mt-2 text-sm text-white/45">
              {dueCards.length > 0
                ? `${dueCards.length} card${dueCards.length === 1 ? '' : 's'} due right now.`
                : 'You are all caught up for today.'}
              <span className="text-white/25"> · {syncLabel}</span>
            </p>
          </div>
          <SyncButton hasUsername={Boolean(profile?.leetcode_username)} className="sm:items-end" />
        </header>

        {!profile?.leetcode_username && (
          <div className="panel mt-6 flex flex-col gap-3 border-amber-400/20 bg-amber-400/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-amber-200/90">
              Add your LeetCode username to start importing submissions automatically.
            </p>
            <Link href="/settings" className="btn-ghost shrink-0 text-amber-100">
              Open settings
            </Link>
          </div>
        )}

        {missingCode !== null && missingCode > 0 && (
          <div className="panel mt-4 flex flex-col gap-3 border-sky-400/20 bg-sky-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" strokeWidth={2} />
              <p className="text-sm text-sky-100/80">
                {missingCode} card{missingCode === 1 ? ' is' : 's are'} missing your solution
                code. LeetCode only returns code to a signed-in session — paste your session
                cookie in Settings to fetch it.
              </p>
            </div>
            <Link href="/settings#code-capture" className="btn-ghost shrink-0 text-sky-100">
              Add session cookie
            </Link>
          </div>
        )}

        {error && (
          <p className="panel mt-6 border-rose-400/20 bg-rose-500/[0.06] p-4 text-sm text-rose-300">
            Could not load your cards: {error.message}
          </p>
        )}

        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            icon={<ListTodo className="h-4 w-4" strokeWidth={2} />}
            label="Due now"
            value={dueCards.length}
            accent="text-amber-300"
            hint={dueCards.length > 0 ? 'Start below' : 'Nothing waiting'}
          />
          <Stat
            icon={<Layers className="h-4 w-4" strokeWidth={2} />}
            label="Ready cards"
            value={allCards.length}
            accent="text-indigo-300"
            hint={allCards.length === 0 ? 'Sync to import' : 'In your collection'}
          />
          <Stat
            icon={<Flame className="h-4 w-4" strokeWidth={2} />}
            label="Reviewed today"
            value={reviewedToday ?? 0}
            accent="text-emerald-300"
            hint={streak > 0 ? `${streak}-day streak` : 'Keeps the streak alive'}
          />
        </section>

        <section className="panel mt-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="label flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5" strokeWidth={2} />
                Last 7 days
              </span>
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                  streak > 0
                    ? 'border-amber-400/25 bg-amber-400/10 text-amber-200'
                    : 'border-white/10 bg-white/[0.03] text-white/40'
                )}
              >
                {streak > 0 ? `🔥 ${streak}-day streak` : 'No streak yet'}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-white/40">
              <span>
                {weekSolved} solved · {weekRevised} revised
              </span>
              <Link
                href="/activity"
                className="inline-flex items-center gap-1 text-indigo-300 transition hover:text-indigo-200"
              >
                View activity
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} />
              </Link>
            </div>
          </div>

          <div className="mt-3">
            <WeekStrip days={weekDays} />
          </div>

          <div className="mt-4">
            <div className="label mb-1">This week&apos;s problems</div>
            <WeeklyChecklist problems={weekProblems} limit={5} />
            {weekProblems.length > 5 && (
              <Link
                href="/activity"
                className="mt-2 inline-flex items-center gap-1 text-[11px] text-indigo-300 transition hover:text-indigo-200"
              >
                See all {weekProblems.length} problems
                <ArrowRight className="h-3 w-3" strokeWidth={2.2} />
              </Link>
            )}
          </div>
        </section>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div>
            <ReviewDeck cards={dueCards} />
          </div>

          <aside className="space-y-3">
            <div className="panel p-4">
              <div className="label mb-3 flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5" strokeWidth={2} />
                Up next
              </div>
              {upcoming.length === 0 ? (
                <p className="text-sm text-white/35">No upcoming reviews scheduled.</p>
              ) : (
                <ul className="space-y-2.5">
                  {upcoming.map((card) => (
                    <li key={card.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-white/75">{card.problem_title}</p>
                        <p className="text-[11px] capitalize text-white/30">{card.difficulty ?? '—'}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-white/35">
                        {formatDistanceToNow(new Date(card.due_date))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="panel p-4">
              <div className="label mb-2">How it works</div>
              <p className="text-xs leading-relaxed text-white/40">
                Rate each card honestly. FSRS schedules it further out the easier you recall it —
                weak cards come back sooner.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-white/40">
                <span className="kbd">Space</span> reveal
                <span className="kbd ml-2">1–4</span> rate
              </div>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  accent,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  accent: string;
  hint: string;
}) {
  return (
    <div className="panel panel-hover flex items-center justify-between p-4">
      <div>
        <div className="label">{label}</div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="stat-value">{value}</span>
          <span className="text-[11px] text-white/30">{hint}</span>
        </div>
      </div>
      <span className={`grid h-9 w-9 place-items-center rounded-xl bg-white/[0.04] ${accent}`}>
        {icon}
      </span>
    </div>
  );
}
