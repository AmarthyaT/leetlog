import Link from 'next/link';
import { redirect } from 'next/navigation';
import { differenceInCalendarDays, formatDistanceToNow, startOfWeek, subDays } from 'date-fns';
import { CalendarClock, CheckCircle2, Code2, Flame, RefreshCw } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  buildActivity,
  getBestReviewStreak,
  getReviewStreak,
  getWeekProblems,
  summarizeReviews,
  type ReviewLogLite,
} from '@/lib/activity';
import { ActivityHeatmap } from '@/components/ActivityHeatmap';
import { TopNav } from '@/components/TopNav';
import { WeekStrip } from '@/components/WeekStrip';
import { WeeklyChecklist } from '@/components/WeeklyChecklist';
import type { CardRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const DIFFICULTY_STYLES: Record<string, string> = {
  Easy: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
  Medium: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  Hard: 'border-rose-400/25 bg-rose-400/10 text-rose-300',
};

export default async function ActivityPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: cards }, { data: logs }] = await Promise.all([
    supabase
      .from('cards')
      .select('*')
      .eq('user_id', user.id)
      .eq('card_status', 'ready')
      .order('solve_date', { ascending: false }),
    supabase
      .from('review_logs')
      .select('card_id, reviewed_at')
      .eq('user_id', user.id)
      .order('reviewed_at', { ascending: false })
      .limit(2000),
  ]);

  const allCards = (cards ?? []) as CardRecord[];
  const reviewLogs = (logs ?? []) as ReviewLogLite[];

  const now = new Date();
  const gridStart = startOfWeek(subDays(now, 7 * 11), { weekStartsOn: 1 });
  const gridLength = differenceInCalendarDays(now, gridStart) + 1;

  const heatDays = buildActivity(allCards, reviewLogs, gridLength, now);
  const yearDays = buildActivity(allCards, reviewLogs, 365, now);
  const weekDays = buildActivity(allCards, reviewLogs, 7, now);
  const weekProblems = getWeekProblems(allCards, reviewLogs, 7, now);

  const reviewSummary = summarizeReviews(reviewLogs);
  const revisedCards = allCards.filter((card) => reviewSummary.has(card.id)).length;
  const weekSolved = weekProblems.filter((problem) => problem.solvedThisWeek).length;
  const weekRevised = weekProblems.filter((problem) => problem.reviewCount > 0).length;
  const weekPending = weekProblems.filter(
    (problem) => problem.solvedThisWeek && problem.reviewCount === 0
  ).length;
  const streak = getReviewStreak(yearDays);
  const bestStreak = getBestReviewStreak(yearDays);

  const recentCards = allCards.slice(0, 30);

  return (
    <>
      <TopNav email={user.email} active="activity" />

      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label">History</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-[34px]">
              Activity
            </h1>
            <p className="mt-2 text-sm text-white/45">
              Every problem you solved, and whether you actually revised it.
            </p>
          </div>
          <Link href="/dashboard" className="btn-ghost self-start sm:self-auto">
            Back to review
          </Link>
        </header>

        <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Code2 className="h-4 w-4" strokeWidth={2} />} label="Problems logged" value={allCards.length} accent="text-indigo-300" />
          <Stat icon={<CheckCircle2 className="h-4 w-4" strokeWidth={2} />} label="Ever revised" value={revisedCards} accent="text-emerald-300" />
          <Stat icon={<RefreshCw className="h-4 w-4" strokeWidth={2} />} label="Total reviews" value={reviewLogs.length} accent="text-sky-300" />
          <Stat icon={<Flame className="h-4 w-4" strokeWidth={2} />} label="Current streak" value={streak} accent="text-amber-300" suffix={streak === 1 ? 'day' : 'days'} />
        </section>

        <section className="panel mt-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="label flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" strokeWidth={2} />
              Last 12 weeks
            </div>
            <div className="text-[11px] text-white/35">
              Shaded by reviews per day · best streak {bestStreak} {bestStreak === 1 ? 'day' : 'days'}
            </div>
          </div>
          <div className="mt-3">
            <ActivityHeatmap days={heatDays} />
          </div>
        </section>

        <section className="panel mt-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="label">This week</div>
              <p className="mt-1 text-xs text-white/40">
                {weekSolved} solved · {weekRevised} revised · {weekPending} still to revise
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/45">
              {streak > 0 ? `🔥 ${streak}-day streak` : 'Start a streak today'}
            </span>
          </div>

          <div className="mt-3">
            <WeekStrip days={weekDays} />
          </div>

          <div className="mt-4">
            <div className="label mb-1">This week&apos;s problems</div>
            <WeeklyChecklist problems={weekProblems} />
          </div>
        </section>

        <section className="panel mt-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
            <div className="label">All problems</div>
            <span className="text-[11px] text-white/30">
              {recentCards.length} of {allCards.length}
            </span>
          </div>

          {recentCards.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-white/35">
              Nothing here yet. Sync your LeetCode submissions to get started.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {recentCards.map((card) => {
                const summary = reviewSummary.get(card.id);

                return (
                  <li
                    key={card.id}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={'https://leetcode.com/problems/' + card.problem_slug}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate text-sm text-white/80 transition hover:text-indigo-300"
                        >
                          {card.problem_title}
                        </Link>
                        <span
                          className={cn(
                            'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                            DIFFICULTY_STYLES[card.difficulty ?? ''] ??
                              'border-white/10 bg-white/5 text-white/50'
                          )}
                        >
                          {card.difficulty ?? '—'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-white/30">
                        Solved {card.solve_date ? formatDistanceToNow(new Date(card.solve_date)) + ' ago' : 'recently'}
                        <span className="text-white/20"> · </span>
                        {card.language ?? 'code'}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <div className="font-mono text-sm text-white/80">{summary?.count ?? 0}</div>
                        <div className="text-[10px] uppercase tracking-wide text-white/30">reviews</div>
                      </div>
                      <div className="min-w-[92px]">
                        <div className="text-[11px] text-white/55">
                          {summary?.lastReviewedAt
                            ? formatDistanceToNow(new Date(summary.lastReviewedAt)) + ' ago'
                            : 'never'}
                        </div>
                        <div className="text-[10px] uppercase tracking-wide text-white/30">last revised</div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  accent,
  suffix,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  accent: string;
  suffix?: string;
}) {
  return (
    <div className="panel flex items-center justify-between p-4">
      <div>
        <div className="label">{label}</div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="stat-value">{value}</span>
          {suffix && <span className="text-[11px] text-white/30">{suffix}</span>}
        </div>
      </div>
      <span className={cn('grid h-9 w-9 place-items-center rounded-xl bg-white/[0.04]', accent)}>
        {icon}
      </span>
    </div>
  );
}
