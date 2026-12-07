'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Code2, History, Loader2, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';

interface CodeStatus {
  codeEnabled: boolean;
  missing: number;
  pending: number;
  readyWithCode: number;
  source: 'env' | 'browser' | null;
}

interface HistoryPage {
  scanned?: number;
  imported?: number;
  skipped?: number;
  failures?: { message: string }[];
  hasNext?: boolean;
  nextOffset?: number;
  error?: string;
}

interface HistoryProgress {
  imported: number;
  scanned: number;
  skipped: number;
}

/** Sleep that resolves early when the panel is unmounted/aborted. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

interface CoverageResult {
  solvedTotal: number;
  dsaSolved: number;
  withCards: number;
  skippedNonProgramming: number;
  missingCount: number;
  missing: { title: string; titleSlug: string; difficulty: string }[];
  recentScanned: number;
  recentAcceptedProgramming: number;
  recentMissing: string[];
}

export function CodeCapturePanel() {
  const [status, setStatus] = useState<CodeStatus | null>(null);
  const [session, setSession] = useState('');
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [coverage, setCoverage] = useState<CoverageResult | null>(null);
  const [progress, setProgress] = useState<HistoryProgress | null>(null);
  const [genProgress, setGenProgress] = useState<{ done: number; remaining: number } | null>(null);
  const [rebuildProgress, setRebuildProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Long-running import/generation loops must stop when the user navigates
  // away, otherwise they keep spending LeetCode/Groq quota in the background.
  const alive = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/cards/backfill-code', { cache: 'no-store' });
      const payload = (await response.json().catch(() => null)) as
        | (CodeStatus & { error?: string })
        | null;

      if (!response.ok || !payload) {
        setError(payload?.error || 'Could not read code-capture status.');
        return;
      }

      setStatus({
        codeEnabled: payload.codeEnabled,
        missing: payload.missing,
        pending: payload.pending ?? 0,
        readyWithCode: payload.readyWithCode ?? 0,
        source: payload.source ?? null,
      });
    } catch {
      setError('Could not read code-capture status.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runBackfill = useCallback(async () => {
    setRunning(true);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch('/api/cards/backfill-code', { method: 'POST' });
      const payload = (await response.json().catch(() => null)) as
        | { updated?: number; noCode?: number; remaining?: number; error?: string }
        | null;

      if (!response.ok) {
        setError(payload?.error || 'Could not fetch submission code.');
      } else {
        const updated = payload?.updated ?? 0;
        const remaining = payload?.remaining ?? 0;
        const parts = [
          updated > 0
            ? `Fetched code for ${updated} card${updated === 1 ? '' : 's'}`
            : 'No new code found',
        ];
        if (remaining > 0) parts.push(`${remaining} still missing`);
        setMessage(parts.join(' · '));
      }
    } catch {
      setError('Could not fetch submission code.');
    } finally {
      setRunning(false);
      await load();
    }
  }, [load]);

  const runCoverage = useCallback(async () => {
    setVerifying(true);
    setCoverage(null);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch('/api/cards/coverage', { cache: 'no-store' });
      const payload = (await response.json().catch(() => null)) as
        | (CoverageResult & { error?: string })
        | null;

      if (!response.ok || !payload) {
        setError(payload?.error || 'Could not verify recent solved problems.');
        return;
      }

      setCoverage(payload);

      if (payload.missingCount === 0) {
        setMessage(
          `Verified all ${payload.dsaSolved} solved DSA problem${
            payload.dsaSolved === 1 ? '' : 's'
          } — every one has a card.`
        );
      } else {
        setError(
          `${payload.missingCount} of ${payload.dsaSolved} solved DSA problem${
            payload.dsaSolved === 1 ? ' is' : 's are'
          } missing from LeetLog. Run Import full history to add them.`
        );
      }
    } catch {
      setError('Could not verify recent solved problems.');
    } finally {
      setVerifying(false);
    }
  }, []);

  const runPendingGeneration = useCallback(async () => {
    setGenerating(true);
    setGenProgress(null);
    setMessage(null);
    setError(null);

    let done = 0;
    let consecutiveFailures = 0;
    let remaining = 0;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      for (let attempt = 0; attempt < 200 && alive.current; attempt += 1) {
        const response = await fetch('/api/cards/generate-pending', {
          method: 'POST',
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as
          | { processed?: number; remaining?: number; error?: string }
          | null;

        if (!alive.current) break;

        if (!response.ok) {
          setError(payload?.error || 'Could not generate the next card.');
          break;
        }

        remaining = payload?.remaining ?? 0;

        if ((payload?.processed ?? 0) > 0) {
          done += 1;
          consecutiveFailures = 0;
        } else if (payload?.error) {
          consecutiveFailures += 1;
          setError(payload.error);
          if (consecutiveFailures >= 2) break;
        }

        setGenProgress({ done, remaining });
        if (remaining === 0) break;

        // Give Groq's per-minute token budget room between cards.
        await sleep(1500, controller.signal);
      }

      if (alive.current && done > 0) {
        setMessage(
          `Generated ${done} card${done === 1 ? '' : 's'}` +
            (remaining > 0 ? ` · ${remaining} still pending` : ' · all caught up')
        );
      }
    } catch {
      if (alive.current) setError('Could not generate the next card.');
    } finally {
      if (alive.current) {
        setGenerating(false);
        await load();
      }
    }
  }, [load]);

  const runRebuild = useCallback(async () => {
    setRebuilding(true);
    setRebuildProgress(null);
    setMessage(null);
    setError(null);

    let done = 0;
    let failures = 0;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const listResponse = await fetch('/api/cards/rebuild', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const listPayload = (await listResponse.json().catch(() => null)) as
        | { cards?: { id: string }[]; error?: string }
        | null;

      if (!alive.current) return;

      if (!listResponse.ok || !listPayload) {
        setError(listPayload?.error || 'Could not list cards to rebuild.');
        return;
      }

      const cards = listPayload.cards ?? [];
      setRebuildProgress({ done: 0, total: cards.length });

      for (const card of cards) {
        if (!alive.current) break;

        const response = await fetch('/api/cards/rebuild', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cardId: card.id }),
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;

        if (!alive.current) break;

        if (!response.ok) {
          failures += 1;
          setError(payload?.error || 'Could not rebuild a card.');
          if (failures >= 2) break;
        } else {
          done += 1;
        }

        setRebuildProgress({ done, total: cards.length });
        // Space requests out to respect Groq's per-minute token budget.
        await sleep(1500, controller.signal);
      }

      if (alive.current && done > 0) {
        setMessage(`Rebuilt ${done} card${done === 1 ? '' : 's'} from your code`);
      }
    } catch {
      if (alive.current) setError('Could not rebuild card explanations.');
    } finally {
      if (alive.current) {
        setRebuilding(false);
        await load();
      }
    }
  }, [load]);

  const runHistoryImport = useCallback(async () => {
    setImporting(true);
    setProgress(null);
    setMessage(null);
    setError(null);

    let offset = 0;
    let imported = 0;
    let scanned = 0;
    let skipped = 0;
    const failures: string[] = [];
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // The API imports at most a handful of problems per call. Walk its pages
      // until the end of the submission history.
      for (let page = 0; page < 200 && alive.current; page += 1) {
        const response = await fetch('/api/cards/backfill-history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ offset }),
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as HistoryPage | null;

        if (!alive.current) break;

        if (!response.ok) {
          setError(payload?.error || 'Could not import your submission history.');
          break;
        }

        imported += payload?.imported ?? 0;
        scanned += payload?.scanned ?? 0;
        skipped += payload?.skipped ?? 0;
        for (const failure of payload?.failures ?? []) failures.push(failure.message);

        setProgress({ imported, scanned, skipped });

        const next = payload?.nextOffset ?? offset;
        if (!payload?.hasNext || next <= offset) break;
        offset = next;
      }

      if (alive.current) {
        const parts = [
          imported > 0
            ? `Imported ${imported} problem${imported === 1 ? '' : 's'}`
            : 'No older problems to import',
        ];
        if (skipped > 0) parts.push(`${skipped} skipped`);
        if (failures.length > 0) parts.push(`${failures.length} failed`);
        setMessage(parts.join(' · '));
        if (failures.length > 0) setError(failures[0]);
      }
    } catch {
      if (alive.current) setError('Could not import your submission history.');
    } finally {
      if (alive.current) {
        setImporting(false);
        await load();
      }
    }

    // Explanations are generated one at a time so Groq stays inside its rate
    // limit instead of receiving a burst of dozens of requests.
    if (imported > 0 && alive.current) {
      await runPendingGeneration();
    }
  }, [load, runPendingGeneration]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch('/api/leetcode-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setError(payload?.error || 'Could not save the session.');
        return;
      }

      setSession('');
      setMessage('Session saved. Fetching any missing code now…');
      await load();
      await runBackfill();
    } catch {
      setError('Could not save the session.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClear() {
    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      await fetch('/api/leetcode-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: '' }),
      });
      setMessage('Session cookie removed.');
      await load();
    } catch {
      setError('Could not remove the session.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={
            status?.codeEnabled
              ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300'
              : 'inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-white/45'
          }
        >
          <Code2 className="h-3 w-3" strokeWidth={2.2} />
          {status === null
            ? 'Checking…'
            : status.codeEnabled
              ? status.source === 'env'
                ? 'Code capture on (server env)'
                : 'Code capture on'
              : 'Code capture off'}
        </span>
        {status && status.missing > 0 && (
          <span className="text-[11px] text-white/35">
            {status.missing} card{status.missing === 1 ? '' : 's'} missing code
          </span>
        )}
        {status && status.pending > 0 && (
          <span className="text-[11px] text-amber-300/70">
            {status.pending} awaiting explanation
          </span>
        )}
        {status && status.codeEnabled && status.missing === 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300/80">
            <CheckCircle2 className="h-3 w-3" strokeWidth={2.4} />
            Every card has its code
          </span>
        )}      </div>

      <p className="text-xs leading-relaxed text-white/40">
        LeetCode keeps submission code private: the public API only returns it to a signed-in
        session. Paste your session cookie here and LeetLog stores it in a secure, httpOnly cookie
        — your browser JavaScript can never read it.
      </p>

      <details className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5">
        <summary className="cursor-pointer list-none text-xs font-medium text-white/60 transition hover:text-white/85">
          How do I find the cookie?
        </summary>
        <ol className="ml-4 mt-2 list-decimal space-y-1 text-xs leading-relaxed text-white/40">
          <li>Sign in to leetcode.com in this browser.</li>
          <li>Open DevTools → Application → Cookies → https://leetcode.com.</li>
          <li>
            Copy the value of{' '}
            <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-[11px] text-white/60">
              LEETCODE_SESSION
            </code>
            .
          </li>
          <li>Paste it below and press Save. Cards that already exist get their code backfilled.</li>
        </ol>
      </details>

      {status?.source === 'env' ? (
        <p className="text-[11px] text-white/35">
          The server environment provides <code className="font-mono text-white/55">LEETCODE_SESSION</code>,
          which takes precedence over the cookie.
        </p>
      ) : (
        <form onSubmit={handleSave} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            value={session}
            onChange={(event) => setSession(event.target.value)}
            placeholder="Paste LEETCODE_SESSION value"
            autoComplete="off"
            spellCheck={false}
            className="field flex-1 font-mono text-xs"
          />
          <button type="submit" disabled={saving || session.trim().length === 0} className="btn-primary shrink-0">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} /> : null}
            {saving ? 'Saving…' : 'Save session'}
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {status?.codeEnabled && status.missing > 0 && (
          <button type="button" onClick={runBackfill} disabled={running || importing || generating || rebuilding || verifying} className="btn-ghost">
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            ) : (
              <RefreshCw className="h-4 w-4" strokeWidth={2} />
            )}
            {running ? 'Fetching…' : `Fetch missing code (${status.missing})`}
          </button>
        )}

        {status?.codeEnabled && (
          <button
            type="button"
            onClick={runCoverage}
            disabled={verifying || importing || generating || rebuilding || running}
            className="btn-ghost"
            title="Compare every solved LeetCode problem and your recent submissions with the cards in LeetLog."
          >
            {verifying ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            ) : (
              <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
            )}
            {verifying ? 'Checking…' : 'Verify all solved'}
          </button>
        )}

        {status?.codeEnabled && (
          <button
            type="button"
            onClick={runHistoryImport}
            disabled={importing || running || generating || rebuilding || verifying}
            className="btn-ghost"
            title="Import every accepted problem from your full LeetCode history, not just the latest 20."
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            ) : (
              <History className="h-4 w-4" strokeWidth={2} />
            )}
            {importing ? 'Importing history…' : 'Import full history'}
          </button>
        )}

        {status && status.pending > 0 && (
          <button
            type="button"
            onClick={runPendingGeneration}
            disabled={generating || importing || rebuilding || verifying}
            className="btn-ghost"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            ) : (
              <Sparkles className="h-4 w-4" strokeWidth={2} />
            )}
            {generating
              ? 'Generating…'
              : `Generate explanations (${status.pending})`}
          </button>
        )}

        {status && status.readyWithCode > 0 && status.pending === 0 && (
          <button
            type="button"
            onClick={runRebuild}
            disabled={rebuilding || generating || importing || running || verifying}
            className="btn-ghost"
            title="Regenerate explanations using the submission code now stored on each card."
          >
            {rebuilding ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            ) : (
              <RefreshCw className="h-4 w-4" strokeWidth={2} />
            )}
            {rebuilding ? 'Rebuilding…' : 'Rebuild from code'}
          </button>
        )}

        {status?.source === 'browser' && (
          <button
            type="button"
            onClick={handleClear}
            disabled={saving || importing || generating || rebuilding || verifying}
            className="text-xs text-white/35 underline-offset-2 transition hover:text-white/60 hover:underline"
          >
            Remove saved session
          </button>
        )}
      </div>

      {status?.codeEnabled && (
        <p className="text-[11px] leading-relaxed text-white/35">
          The public feed only lists your latest 20 accepted submissions. With a session, full
          history walks your entire submission list and imports every solved problem, oldest pages
          included.
        </p>
      )}

      {importing && progress && (
        <p className="text-[11px] text-white/45">
          Scanned {progress.scanned} submission{progress.scanned === 1 ? '' : 's'} · imported{' '}
          {progress.imported} · skipped {progress.skipped}
        </p>
      )}

      {generating && genProgress && (
        <p className="text-[11px] text-white/45">
          Generated {genProgress.done} card{genProgress.done === 1 ? '' : 's'} ·{' '}
          {genProgress.remaining} left
        </p>
      )}

      {rebuilding && rebuildProgress && (
        <p className="text-[11px] text-white/45">
          Rebuilt {rebuildProgress.done} of {rebuildProgress.total} card
          {rebuildProgress.total === 1 ? '' : 's'}
        </p>
      )}

      {coverage && (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11px] leading-relaxed text-white/45">
          <p>
            LeetCode: {coverage.solvedTotal} solved · {coverage.dsaSolved} DSA ·{' '}
            {coverage.withCards} in LeetLog
            {coverage.skippedNonProgramming > 0
              ? ` · ${coverage.skippedNonProgramming} SQL/pandas skipped`
              : ''}
          </p>
          <p className="mt-0.5 text-white/30">
            Checked the last {coverage.recentScanned} submission
            {coverage.recentScanned === 1 ? '' : 's'}: {coverage.recentAcceptedProgramming}{' '}
            accepted DSA problem{coverage.recentAcceptedProgramming === 1 ? '' : 's'},{' '}
            {coverage.recentMissing.length} missing.
          </p>
          {coverage.missing.length > 0 && (
            <ul className="mt-1.5 space-y-1 text-amber-200/80">
              {coverage.missing.slice(0, 12).map((problem) => (
                <li key={problem.titleSlug}>
                  Missing: {problem.title}{' '}
                  <span className="text-white/30">({problem.difficulty})</span>
                </li>
              ))}
              {coverage.missingCount > coverage.missing.length && (
                <li>…and {coverage.missingCount - coverage.missing.length} more</li>
              )}
            </ul>
          )}
        </div>
      )}

      {message && (
        <p className="flex items-center gap-2 text-xs text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.4} />
          {message}
        </p>
      )}
      {error && (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-rose-300">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
          {error}
        </p>
      )}
    </div>
  );
}
