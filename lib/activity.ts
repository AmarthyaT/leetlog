import { format, startOfDay, subDays } from 'date-fns';
import type { CardRecord } from '@/lib/types';

export interface ReviewLogLite {
  card_id: string;
  reviewed_at: string;
}

export interface ActivityDay {
  /** Local date key, `yyyy-MM-dd`. */
  date: string;
  solved: number;
  reviewed: number;
}

export interface WeekProblem {
  card: CardRecord;
  reviewCount: number;
  lastReviewedAt: string | null;
  solvedThisWeek: boolean;
}

export function dateKey(value: Date | string): string {
  return format(typeof value === 'string' ? new Date(value) : value, 'yyyy-MM-dd');
}

/**
 * Roll up solved + reviewed counts per local day for the last `days` days
 * (including today), oldest first.
 */
export function buildActivity(
  cards: CardRecord[],
  logs: ReviewLogLite[],
  days: number,
  now: Date = new Date()
): ActivityDay[] {
  const start = startOfDay(subDays(now, days - 1));
  const byDate = new Map<string, ActivityDay>();

  for (let index = 0; index < days; index += 1) {
    const key = dateKey(subDays(start, -index));
    byDate.set(key, { date: key, solved: 0, reviewed: 0 });
  }

  for (const card of cards) {
    if (!card.solve_date) continue;
    const solved = new Date(card.solve_date);
    if (solved < start) continue;
    const day = byDate.get(dateKey(solved));
    if (day) day.solved += 1;
  }

  for (const log of logs) {
    const reviewed = new Date(log.reviewed_at);
    if (reviewed < start) continue;
    const day = byDate.get(dateKey(reviewed));
    if (day) day.reviewed += 1;
  }

  return Array.from(byDate.values());
}

export interface CardReviewSummary {
  count: number;
  lastReviewedAt: string | null;
}

export function summarizeReviews(logs: ReviewLogLite[]): Map<string, CardReviewSummary> {
  const reviewByCard = new Map<string, CardReviewSummary>();

  for (const log of logs) {
    const entry = reviewByCard.get(log.card_id) ?? { count: 0, lastReviewedAt: null };
    entry.count += 1;
    if (!entry.lastReviewedAt || new Date(log.reviewed_at) > new Date(entry.lastReviewedAt)) {
      entry.lastReviewedAt = log.reviewed_at;
    }
    reviewByCard.set(log.card_id, entry);
  }

  return reviewByCard;
}

/**
 * Problems touched this week: solved in the window, or revised in the window.
 * Keeping revised problems in the list means the checklist still shows what you
 * worked on during a week with no new solves.
 */
export function getWeekProblems(
  cards: CardRecord[],
  logs: ReviewLogLite[],
  days: number = 7,
  now: Date = new Date()
): WeekProblem[] {
  const start = startOfDay(subDays(now, days - 1));
  const recentLogs = logs.filter((log) => new Date(log.reviewed_at) >= start);
  const reviewByCard = summarizeReviews(recentLogs);

  return cards
    .map((card) => {
      const entry = reviewByCard.get(card.id);
      const solvedThisWeek = Boolean(card.solve_date && new Date(card.solve_date) >= start);

      if (!solvedThisWeek && !entry) return null;

      return {
        card,
        reviewCount: entry?.count ?? 0,
        lastReviewedAt: entry?.lastReviewedAt ?? null,
        solvedThisWeek,
      };
    })
    .filter((problem): problem is WeekProblem => problem !== null)
    .sort((a, b) => {
      if (a.solvedThisWeek !== b.solvedThisWeek) return a.solvedThisWeek ? -1 : 1;
      const aTime = new Date(a.card.solve_date ?? a.lastReviewedAt ?? 0).getTime();
      const bTime = new Date(b.card.solve_date ?? b.lastReviewedAt ?? 0).getTime();
      return bTime - aTime;
    });
}

/**
 * Trailing streak of days with at least one review. Today is allowed to be
 * empty so the streak doesn't appear broken before you review anything.
 */
export function getReviewStreak(days: ActivityDay[]): number {
  let index = days.length - 1;
  if (index >= 0 && days[index].reviewed === 0) index -= 1;
  let streak = 0;
  while (index >= 0 && days[index].reviewed > 0) {
    streak += 1;
    index -= 1;
  }
  return streak;
}

export function getBestReviewStreak(days: ActivityDay[]): number {
  let best = 0;
  let current = 0;
  for (const day of days) {
    if (day.reviewed > 0) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 0;
    }
  }
  return best;
}

/** 0–4 bucket used to shade heatmap cells. */
export function activityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

export const ACTIVITY_LEVEL_CLASS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-white/[0.05] border-white/[0.06]',
  1: 'bg-emerald-500/20 border-emerald-400/20',
  2: 'bg-emerald-500/40 border-emerald-400/30',
  3: 'bg-emerald-500/65 border-emerald-400/40',
  4: 'bg-emerald-400/90 border-emerald-300/50',
};
