'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  Lightbulb,
  Sparkles,
  Timer,
} from 'lucide-react';
import { patternColors, type Pattern } from '@/lib/patterns';
import type { CardRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface EssenceCardProps {
  card: CardRecord;
  revealed: boolean;
  busy?: boolean;
  onReveal?: () => void;
  onRate?: (rating: 1 | 2 | 3 | 4) => void;
}

const DIFFICULTY_STYLES: Record<string, string> = {
  Easy: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
  Medium: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  Hard: 'border-rose-400/25 bg-rose-400/10 text-rose-300',
};

const RATINGS = [
  {
    rating: 1 as const,
    label: 'Again',
    hint: '1',
    className: 'border-rose-400/20 bg-rose-500/10 text-rose-300 hover:border-rose-400/40 hover:bg-rose-500/20',
  },
  {
    rating: 2 as const,
    label: 'Hard',
    hint: '2',
    className: 'border-amber-400/20 bg-amber-500/10 text-amber-300 hover:border-amber-400/40 hover:bg-amber-500/20',
  },
  {
    rating: 3 as const,
    label: 'Good',
    hint: '3',
    className: 'border-emerald-400/20 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/40 hover:bg-emerald-500/20',
  },
  {
    rating: 4 as const,
    label: 'Easy',
    hint: '4',
    className: 'border-sky-400/20 bg-sky-500/10 text-sky-300 hover:border-sky-400/40 hover:bg-sky-500/20',
  },
];

export function EssenceCard({ card, revealed, busy, onReveal, onRate }: EssenceCardProps) {
  const difficulty = card.difficulty ?? 'Medium';
  const patterns = card.pattern_tags ?? [];
  const gotchas = card.gotchas ?? [];

  return (
    <article className="panel animate-rise overflow-hidden">
      <div className="h-1 w-full bg-gradient-to-r from-indigo-400/70 via-violet-500/60 to-fuchsia-500/50" />

      <header className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
                DIFFICULTY_STYLES[difficulty] ?? DIFFICULTY_STYLES.Medium
              )}
            >
              {difficulty}
            </span>
            <span className="font-mono text-[11px] text-white/35">#{card.problem_id}</span>
            <span className="text-[11px] text-white/30">·</span>
            <span className="text-[11px] capitalize text-white/40">{card.language ?? 'code'}</span>
          </div>

          <h2 className="mt-2 flex flex-wrap items-center gap-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
            <Link
              href={'https://leetcode.com/problems/' + card.problem_slug}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 transition hover:text-indigo-300"
            >
              {card.problem_title}
              <ArrowUpRight className="h-4 w-4 text-white/30" strokeWidth={2.2} />
            </Link>
          </h2>

          <div className="mt-1.5 text-xs text-white/35">
            {card.solve_date
              ? 'Solved ' + formatDistanceToNow(new Date(card.solve_date)) + ' ago'
              : 'Recently solved'}
            {card.lc_topic_tags && card.lc_topic_tags.length > 0 && (
              <span className="text-white/25"> · {card.lc_topic_tags.slice(0, 3).join(', ')}</span>
            )}
          </div>
        </div>

        {patterns.length > 0 && (
          <div className="flex flex-wrap gap-1.5 sm:max-w-[45%] sm:justify-end">
            {patterns.map((pattern) => (
              <span
                key={pattern}
                className={cn(
                  'rounded-md border px-2 py-0.5 text-[11px] font-medium',
                  patternColors[pattern as Pattern] ?? 'border-white/10 bg-white/5 text-white/60'
                )}
              >
                {pattern}
              </span>
            ))}
          </div>
        )}
      </header>

      {!revealed ? (
        <div className="px-5 pb-6 sm:px-6">
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-white/12 bg-white/[0.015] px-6 py-10 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-300">
              <Lightbulb className="h-5 w-5" strokeWidth={2} />
            </span>
            <div>
              <p className="text-sm font-medium text-white">Recall it before you read it</p>
              <p className="mt-1 text-sm text-white/40">
                Explain the pattern and complexity to yourself, then reveal the card.
              </p>
            </div>
            {onReveal && (
              <button type="button" onClick={onReveal} className="btn-primary">
                <Eye className="h-4 w-4" strokeWidth={2.2} />
                Reveal answer
                <span className="kbd ml-1">Space</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="animate-fade">
          <Section
            label="Core intuition"
            icon={<Sparkles className="h-3.5 w-3.5" strokeWidth={2} />}
            className="border-t border-white/[0.06] bg-indigo-500/[0.04]"
          >
            <p className="text-[15px] leading-relaxed text-white/85">{card.core_intuition}</p>
          </Section>

          <div className="grid grid-cols-1 border-t border-white/[0.06] md:grid-cols-2">
            <Section label="What your code does" className="md:border-r md:border-white/[0.06]">
              <p className="text-sm leading-relaxed text-white/65">{card.approach_summary}</p>
            </Section>
            <Section
              label="The optimal approach"
              className="bg-white/[0.015]"
              icon={<Sparkles className="h-3.5 w-3.5 text-emerald-300/80" strokeWidth={2} />}
            >
              <p className="text-sm leading-relaxed text-white/70">{card.optimal_approach}</p>
            </Section>
          </div>

          {gotchas.length > 0 && (
            <Section
              label="Gotchas"
              icon={<AlertTriangle className="h-3.5 w-3.5 text-amber-300/80" strokeWidth={2} />}
              className="border-t border-white/[0.06]"
            >
              <ul className="space-y-2">
                {gotchas.map((gotcha, index) => (
                  <li key={index} className="flex gap-2.5 text-sm leading-relaxed text-white/60">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-amber-300/70" />
                    {gotcha}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-5 py-3.5 sm:px-6">
            <Complexity icon={<Timer className="h-3.5 w-3.5" strokeWidth={2} />} label="Time" value={card.time_complexity} />
            <Complexity icon={<Timer className="h-3.5 w-3.5" strokeWidth={2} />} label="Space" value={card.space_complexity} />
          </div>

          <details open className="group border-t border-white/[0.06]">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-xs font-medium text-white/45 transition hover:text-white/70 sm:px-6">
              <Code2 className="h-3.5 w-3.5" strokeWidth={2} />
              Your solution
              {card.language && (
                <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-white/40">
                  {card.language}
                </span>
              )}
              <span className="ml-auto text-[10px] uppercase tracking-wider text-white/25 group-open:hidden">
                Show
              </span>
              <span className="ml-auto hidden text-[10px] uppercase tracking-wider text-white/25 group-open:inline">
                Hide
              </span>
            </summary>

            {card.submitted_code ? (
              <CodeBlock code={card.submitted_code} />
            ) : (
              <div className="flex items-start gap-2.5 border-t border-white/[0.06] px-5 py-4 sm:px-6">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300/70" strokeWidth={2} />
                <p className="text-xs leading-relaxed text-white/40">
                  The code for this submission was not captured. LeetCode only shares submission
                  code with a signed-in session — enable code capture in{' '}
                  <Link href="/settings#code-capture" className="text-indigo-300 hover:text-indigo-200">
                    Settings
                  </Link>
                  .
                </p>
              </div>
            )}
          </details>
        </div>
      )}

      {onRate && (
        <footer className="border-t border-white/[0.06] bg-white/[0.02] p-3.5 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] text-white/35">
              {revealed ? 'How well did you recall it?' : 'Reveal the card to rate it'}
            </span>
            <div className="grid grid-cols-4 gap-2">
              {RATINGS.map((item) => (
                <button
                  key={item.rating}
                  type="button"
                  disabled={!revealed || busy}
                  onClick={() => onRate(item.rating)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                    item.className
                  )}
                >
                  {item.label}
                  <span className="kbd hidden sm:inline-flex">{item.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </footer>
      )}
    </article>
  );
}

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be blocked; the code stays selectable.
    }
  }

  return (
    <div className="border-t border-white/[0.06]">
      <div className="flex items-center justify-between px-5 py-2 sm:px-6">
        <span className="text-[10px] uppercase tracking-wider text-white/25">Submission code</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-white/40 transition hover:bg-white/[0.06] hover:text-white/70"
        >
          {copied ? (
            <CheckCircle2 className="h-3 w-3 text-emerald-300" strokeWidth={2.4} />
          ) : (
            <Copy className="h-3 w-3" strokeWidth={2} />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="max-h-80 overflow-auto bg-black/40 px-5 py-4 font-mono text-[12.5px] leading-relaxed text-white/70 sm:px-6">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Section({
  label,
  icon,
  className,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn('px-5 py-4 sm:px-6', className)}>
      <div className="label mb-2 flex items-center gap-1.5">
        {icon}
        {label}
      </div>
      {children}
    </section>
  );
}

function Complexity({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | null;
}) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/45">
      {icon}
      <span className="text-white/35">{label}</span>
      <span className="font-mono text-white/75">{value}</span>
    </span>
  );
}
