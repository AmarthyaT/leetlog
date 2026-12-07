const W = [0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0589,
  1.469, 0.1544, 1.0070, 1.9395, 0.1100, 0.2900, 2.2700, 0.2500, 2.9898];

const DECAY = -0.5;
const FACTOR = 0.9 ** (1 / DECAY) - 1;
const REQUEST_RETENTION = 0.9;

export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy
export type State = 'new' | 'learning' | 'review' | 'relearning';

export interface FSRSCard {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: State;
  due_date: Date;
  last_reviewed_at: Date | null;
}

/** Shape of the FSRS columns in the `cards` table. */
export interface CardFsrsRow {
  fsrs_stability: number | null;
  fsrs_difficulty: number | null;
  fsrs_reps: number | null;
  fsrs_lapses: number | null;
  fsrs_state: State | null;
  due_date: string | Date;
  last_reviewed_at: string | Date | null;
}

export function toFsrsCard(row: CardFsrsRow): FSRSCard {
  return {
    stability: row.fsrs_stability ?? 1,
    difficulty: row.fsrs_difficulty ?? 5,
    reps: row.fsrs_reps ?? 0,
    lapses: row.fsrs_lapses ?? 0,
    state: row.fsrs_state ?? 'new',
    due_date: new Date(row.due_date),
    last_reviewed_at: row.last_reviewed_at ? new Date(row.last_reviewed_at) : null,
  };
}

export function toCardUpdate(card: FSRSCard) {
  return {
    fsrs_stability: card.stability,
    fsrs_difficulty: card.difficulty,
    fsrs_reps: card.reps,
    fsrs_lapses: card.lapses,
    fsrs_state: card.state,
    due_date: card.due_date.toISOString(),
    last_reviewed_at: card.last_reviewed_at ? card.last_reviewed_at.toISOString() : null,
  };
}

export function getRetention(card: FSRSCard, now: Date = new Date()): number {
  if (!card.last_reviewed_at) return 1.0;

  const elapsedDays = (now.getTime() - card.last_reviewed_at.getTime()) / (1000 * 60 * 60 * 24);
  return Math.pow(1 + FACTOR * elapsedDays / Math.max(card.stability, 0.1), DECAY);
}

/**
 * Interval needed to decay to the requested retention.
 * At the default 0.9 retention this is approximately equal to stability.
 */
export function getNextIntervalDays(stability: number, rating: Rating): number {
  if (rating === 1) return 0; // Again -> due immediately

  const interval = (stability / FACTOR) * (Math.pow(REQUEST_RETENTION, 1 / DECAY) - 1);
  return Math.max(1, Math.round(interval));
}

function getNewStability(card: FSRSCard, rating: Rating): number {
  if (card.state === 'new') {
    return W[rating - 1];
  }

  if (rating === 1) {
    return Math.max(
      0.1,
      Math.min(
        card.stability * Math.exp(W[13] * (1 - card.difficulty) + W[14] * Math.pow(card.stability, -W[15])),
        card.stability
      )
    );
  }

  const difficulty = card.difficulty;
  const stability = card.stability;
  const retention = getRetention(card);

  if (rating === 2) {
    return stability * Math.exp(W[15] * (1 - difficulty) + W[16] * Math.pow(stability, -0.5));
  }

  if (rating === 3) {
    return stability * (1 + Math.exp(W[8]) * (1 - retention));
  }

  return stability * (1 + Math.exp(W[9] * (1 - difficulty) + W[10]) * (1 - retention));
}

function getNewDifficulty(card: FSRSCard, rating: Rating): number {
  const nextDifficulty = card.difficulty - W[6] * (rating - 3);
  return Math.max(1, Math.min(10, nextDifficulty));
}

export function scheduleCard(card: FSRSCard, rating: Rating, now: Date = new Date()): FSRSCard {
  const isAgain = rating === 1;
  const isNew = card.state === 'new';

  let nextState: State = card.state;
  let lapses = card.lapses;

  if (isAgain) {
    if (card.state === 'review') lapses += 1;
    nextState = card.state === 'new' ? 'learning' : 'relearning';
  } else {
    nextState = 'review';
  }

  const newStability = getNewStability(card, rating);
  const newDifficulty = isNew ? W[4] - W[5] * (rating - 3) : getNewDifficulty(card, rating);
  const interval = getNextIntervalDays(newStability, rating);
  const nextDueDate = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);

  return {
    stability: newStability,
    difficulty: newDifficulty,
    reps: card.reps + 1,
    lapses,
    state: nextState,
    due_date: nextDueDate,
    last_reviewed_at: now,
  };
}

export function getDueCards<T extends { due_date: string | Date }>(cards: T[], now: Date = new Date()): T[] {
  return cards.filter((card) => new Date(card.due_date).getTime() <= now.getTime());
}

export function getForecast(cards: FSRSCard[], days: number = 14): { date: string; count: number }[] {
  const forecast: Record<string, number> = {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < days; i++) {
    const date = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
    forecast[date.toISOString().split('T')[0]] = 0;
  }

  for (const card of cards) {
    const due = new Date(card.due_date);
    due.setHours(0, 0, 0, 0);

    if (due.getTime() < today.getTime()) {
      forecast[today.toISOString().split('T')[0]] += 1;
    } else {
      const dateString = due.toISOString().split('T')[0];
      if (forecast[dateString] !== undefined) {
        forecast[dateString] += 1;
      }
    }
  }

  return Object.keys(forecast).sort().map((date) => ({ date, count: forecast[date] }));
}
