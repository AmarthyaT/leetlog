'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SyncButtonProps {
  hasUsername: boolean;
  className?: string;
}

interface SyncResponse {
  newCards?: number;
  refreshed?: number;
  skipped?: number;
  missingCode?: number;
  scanned?: number;
  remaining?: number;
  usedSession?: boolean;
  truncated?: boolean;
  failures?: { message: string }[];
  error?: string;
}

export function SyncButton({ hasUsername, className }: SyncButtonProps) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'syncing' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function handleClick() {
    if (state === 'syncing') return;
    setState('syncing');
    setMessage(null);

    try {
      const response = await fetch('/api/sync', { method: 'POST' });
      const payload = (await response.json().catch(() => null)) as SyncResponse | null;

      if (!response.ok) {
        throw new Error(payload?.error || 'Sync failed.');
      }

      const added = payload?.newCards ?? 0;
      const refreshed = payload?.refreshed ?? 0;
      const skipped = payload?.skipped ?? 0;
      const missingCode = payload?.missingCode ?? 0;
      const scanned = payload?.scanned ?? 0;
      const remaining = payload?.remaining ?? 0;
      const failed = payload?.failures?.length ?? 0;

      const parts = [
        added > 0 ? `Added ${added} new card${added === 1 ? '' : 's'}` : 'No new solves found',
      ];
      if (scanned > 0) {
        parts.push(
          `checked ${scanned} recent submission${scanned === 1 ? '' : 's'}` +
            (payload?.usedSession ? ' (authenticated history)' : ' (public feed, latest 20)')
        );
      }
      if (skipped > 0) parts.push(`skipped ${skipped} SQL/pandas submission${skipped === 1 ? '' : 's'}`);
      if (refreshed > 0) parts.push(`refreshed ${refreshed} existing card${refreshed === 1 ? '' : 's'}`);
      if (missingCode > 0) parts.push(`${missingCode} without code`);
      if (remaining > 0) {
        parts.push(`${remaining} older problem${remaining === 1 ? '' : 's'} pending — run Import full history`);
      }
      if (failed > 0) parts.push(`${failed} failed`);

      setMessage(parts.join(' · '));
      setState(failed > 0 ? 'error' : 'done');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sync failed.');
      setState('error');
    }
  }

  if (!hasUsername) {
    return (
      <Link href="/settings" className={cn('btn-primary', className)}>
        Connect LeetCode
      </Link>
    );
  }

  return (
    <div className={cn('flex flex-col items-end gap-1', className)}>
      <button type="button" onClick={handleClick} disabled={state === 'syncing'} className="btn-primary">
        {state === 'syncing' ? (
          <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={2.2} />
        ) : state === 'done' ? (
          <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} />
        ) : state === 'error' ? (
          <TriangleAlert className="h-4 w-4" strokeWidth={2.2} />
        ) : (
          <RefreshCw className="h-4 w-4" strokeWidth={2.2} />
        )}
        {state === 'syncing' ? 'Syncing…' : 'Sync now'}
      </button>
      {message && (
        <span
          className={cn(
            'max-w-[240px] text-right text-[11px] leading-snug',
            state === 'error' ? 'text-amber-300/80' : 'text-emerald-300/80'
          )}
        >
          {message}
        </span>
      )}
    </div>
  );
}
