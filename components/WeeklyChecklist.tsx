import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { CheckCircle2, Circle, ExternalLink } from 'lucide-react';
import type { WeekProblem } from '@/lib/activity';
import { cn } from '@/lib/utils';

const DIFFICULTY_STYLES: Record<string, string> = {
  Easy: 'text-emerald-300/80',
  Medium: 'text-amber-300/80',
  Hard: 'text-rose-300/80',
};

export function WeeklyChecklist({
  problems,
  limit,
}: {
  problems: WeekProblem[];
  limit?: number;
}) {
  const visible = typeof limit === 'number' ? problems.slice(0, limit) : problems;

  if (visible.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-sm text-white/35">
        Nothing solved or revised in the last 7 days. Sync after your next accepted submission.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-white/[0.05]">
      {visible.map(({ card, reviewCount, lastReviewedAt }) => {
        const revised = reviewCount > 0;

        return (
          <li key={card.id} className="flex items-center gap-3 py-2.5">
            {revised ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-400/90"
                strokeWidth={2.2}
                aria-label="Revised"
              />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-white/20" strokeWidth={2} aria-label="Not revised" />
            )}

            <div className="min-w-0 flex-1">
              <Link
                href={'https://leetcode.com/problems/' + card.problem_slug}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex max-w-full items-center gap-1.5"
              >
                <span
                  className={cn(
                    'truncate text-sm',
                    revised ? 'text-white/80' : 'text-white/60'
                  )}
                >
                  {card.problem_title}
                </span>
                <ExternalLink className="h-3 w-3 shrink-0 text-white/0 transition group-hover:text-white/40" />
              </Link>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/30">
                <span className={DIFFICULTY_STYLES[card.difficulty ?? ''] ?? 'text-white/30'}>
                  {card.difficulty ?? '—'}
                </span>
                <span>·</span>
                <span className="capitalize">{card.language ?? 'code'}</span>
                {card.solve_date && (
                  <>
                    <span>·</span>
                    <span>{formatDistanceToNow(new Date(card.solve_date))} ago</span>
                  </>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right">
              {revised ? (
                <>
                  <span className="block text-[11px] font-medium text-emerald-300/90">
                    revised {reviewCount}×
                  </span>
                  {lastReviewedAt && (
                    <span className="block text-[10px] text-white/30">
                      {formatDistanceToNow(new Date(lastReviewedAt))} ago
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[11px] text-amber-300/70">to revise</span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
