'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { EssenceCard } from '@/components/EssenceCard';
import type { CardRecord } from '@/lib/types';

export function ReviewDeck({ cards }: { cards: CardRecord[] }) {
  const router = useRouter();
  const [queue, setQueue] = useState(cards);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(Date.now());

  const total = Math.max(queue.length + reviewed, cards.length);
  const current = queue[index];

  useEffect(() => {
    shownAt.current = Date.now();
    setRevealed(false);
  }, [index]);

  const handleRate = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!current || busy) return;

      setBusy(true);
      setError(null);

      try {
        const response = await fetch('/api/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cardId: current.id,
            rating,
            timeSpentSeconds: Math.round((Date.now() - shownAt.current) / 1000),
          }),
        });

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error || 'Could not save your review.');
        }

        const remaining = queue.filter((_, cardIndex) => cardIndex !== index);
        setQueue(remaining);
        setReviewed((count) => count + 1);
        setIndex(Math.max(0, Math.min(index, remaining.length - 1)));
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not save your review.');
      } finally {
        setBusy(false);
      }
    },
    [busy, current, index, queue, router]
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!current) return;

      if (!revealed && (event.code === 'Space' || event.key === 'Enter')) {
        event.preventDefault();
        setRevealed(true);
        return;
      }

      if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        void handleRate(Number(event.key) as 1 | 2 | 3 | 4);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, handleRate, revealed]);

  if (!current) {
    return (
      <div className="panel animate-rise overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-emerald-400/60 via-teal-400/50 to-sky-400/40" />
        <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-300">
            <CheckCircle2 className="h-6 w-6" strokeWidth={2} />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-white">
              {reviewed > 0 ? 'Session complete' : 'Nothing due right now'}
            </h2>
            <p className="mt-1 text-sm text-white/45">
              {reviewed > 0
                ? `You reviewed ${reviewed} card${reviewed === 1 ? '' : 's'}. They will come back when they are due again.`
                : 'New cards appear after your next LeetCode sync.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => router.refresh()} className="btn-ghost">
              <RotateCcw className="h-4 w-4" strokeWidth={2} />
              Refresh queue
            </button>
            <Link href="/settings" className="btn-primary">
              Manage sync
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const progress = total > 0 ? Math.round((reviewed / total) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-500 to-fuchsia-500 transition-[width] duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="font-mono text-[11px] tabular-nums text-white/40">
          {reviewed} / {total}
        </span>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      <EssenceCard
        card={current}
        revealed={revealed}
        busy={busy}
        onReveal={() => setRevealed(true)}
        onRate={handleRate}
      />
    </div>
  );
}
