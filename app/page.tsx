import Link from 'next/link';
import { ArrowRight, Brain, CalendarClock, Code2, Sparkles, Zap } from 'lucide-react';

const FEATURES = [
  {
    icon: Code2,
    title: 'Reads your real code',
    body: 'Every accepted submission is analysed — not just the problem statement — so the card reflects how you actually solved it.',
  },
  {
    icon: Brain,
    title: 'Cards, not notes',
    body: 'Pattern, core intuition, optimal approach, gotchas and complexity in one glance-sized card.',
  },
  {
    icon: CalendarClock,
    title: 'Scheduled by FSRS',
    body: 'A modern spaced-repetition model decides when each card is worth reviewing again.',
  },
];

export default function Home() {
  return (
    <main className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(600px_320px_at_50%_-10%,rgba(124,108,255,0.22),transparent_70%)]" />

      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 text-white shadow-[0_10px_30px_-12px_rgba(139,92,246,0.9)]">
            <Sparkles className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="text-base font-semibold tracking-tight text-white">
            Leet<span className="text-white/50">Log</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/login" className="btn-ghost">
            Sign in
          </Link>
          <Link href="/dashboard" className="btn-primary">
            Open app
            <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
          </Link>
        </div>
      </header>

      <section className="mx-auto w-full max-w-3xl px-4 pb-10 pt-14 text-center sm:px-6 sm:pt-20">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[11px] font-medium text-white/50">
          <Zap className="h-3 w-3 text-indigo-300" strokeWidth={2.4} />
          Automatic revision for LeetCode
        </span>

        <h1 className="text-balance mt-6 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-6xl">
          You solved it once.
          <br />
          <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">
            Remember it forever.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-xl text-balance text-[15px] leading-relaxed text-white/45 sm:text-base">
          LeetLog turns your accepted LeetCode submissions into spaced-repetition cards, so you
          revise the pattern and the intuition — not the whole solution over again.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/login" className="btn-primary px-5 py-3">
            Start reviewing
            <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
          </Link>
          <Link href="/dashboard" className="btn-ghost px-5 py-3">
            I already have an account
          </Link>
        </div>
        <p className="mt-3 text-[11px] text-white/25">
          No extension required · uses your public LeetCode profile
        </p>
      </section>

      <section className="mx-auto w-full max-w-4xl px-4 pb-16 sm:px-6">
        <div className="panel mx-auto overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-indigo-400/70 via-violet-500/60 to-fuchsia-500/50" />
          <div className="flex flex-col gap-5 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                Medium
              </span>
              <span className="font-mono text-[11px] text-white/30">#15</span>
              <span className="text-[11px] text-white/25">·</span>
              <span className="text-[11px] text-white/40">python3</span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">3Sum</h2>
            <div>
              <p className="label mb-2">Core intuition</p>
              <p className="text-sm leading-relaxed text-white/65">
                Sorting lets you fix one anchor and turn the rest into a two-pointer search for the
                complement — skipping duplicates as you move.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {['Two Pointers', 'Sorting'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-indigo-400/20 bg-indigo-400/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300"
                >
                  {tag}
                </span>
              ))}
              <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/50">
                O(n²) · O(1)
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="panel panel-hover p-5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-indigo-300">
                  <Icon className="h-4 w-4" strokeWidth={2} />
                </span>
                <h3 className="mt-3.5 text-sm font-semibold text-white">{feature.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-white/40">{feature.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-white/[0.06] py-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-white/25 sm:flex-row sm:px-6">
          <span>LeetLog — revision that sticks.</span>
          <span>Not affiliated with LeetCode.</span>
        </div>
      </footer>
    </main>
  );
}
