'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Brain, Sparkles, Timer } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);

    const supabase = createClient();
    const result =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin + '/auth/callback' },
          });

    if (result.error) {
      setMessage(result.error.message);
      setLoading(false);
      return;
    }

    if (mode === 'signup' && !result.data.session) {
      setMessage('Check your email to confirm your account, then sign in.');
      setLoading(false);
      return;
    }

    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.06] p-12 lg:flex">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-indigo-500/20 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-[380px] w-[380px] rounded-full bg-fuchsia-500/10 blur-[120px]" />

        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 text-white">
            <Sparkles className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="text-base font-semibold tracking-tight text-white">
            Leet<span className="text-white/50">Log</span>
          </span>
        </Link>

        <div className="relative max-w-md">
          <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-white">
            Stop forgetting the problems you already solved.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-white/45">
            LeetLog reads your accepted LeetCode submissions and turns each one into a compact
            revision card — pattern, intuition, complexity and gotchas, scheduled with FSRS.
          </p>

          <div className="mt-10 space-y-4">
            <Feature
              icon={<Brain className="h-4 w-4" strokeWidth={2} />}
              title="Recall, not re-read"
              body="Each card hides the answer until you have tried to reconstruct it."
            />
            <Feature
              icon={<Timer className="h-4 w-4" strokeWidth={2} />}
              title="Spaced automatically"
              body="FSRS decides when a card is worth your time again."
            />
          </div>
        </div>

        <p className="relative text-xs text-white/25">
          Works with any public LeetCode profile.
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 text-white">
              <Sparkles className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="text-base font-semibold tracking-tight text-white">
              Leet<span className="text-white/50">Log</span>
            </span>
          </div>

          <div className="panel p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight text-white">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-1.5 text-sm text-white/40">
              {mode === 'signin'
                ? 'Sign in to open your review queue.'
                : 'Start turning solved problems into memory.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="label mb-1.5 block">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="field"
                  placeholder="you@example.com"
                />
              </label>

              <label className="block">
                <span className="label mb-1.5 block">Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="field"
                  placeholder="At least 6 characters"
                />
              </label>

              {message && (
                <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
                  {message}
                </p>
              )}

              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
                {!loading && <ArrowRight className="h-4 w-4" strokeWidth={2.2} />}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setMessage(null);
              }}
              className="mt-5 w-full text-center text-sm text-white/40 transition hover:text-white/70"
            >
              {mode === 'signin' ? (
                <>
                  No account yet? <span className="text-indigo-300">Sign up</span>
                </>
              ) : (
                <>
                  Already have an account? <span className="text-indigo-300">Sign in</span>
                </>
              )}
            </button>
          </div>

          <p className="mt-6 text-center text-xs text-white/25">
            <Link href="/" className="transition hover:text-white/50">
              ← Back to home
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}

function Feature({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-indigo-300">
        {icon}
      </span>
      <div>
        <p className="text-sm font-medium text-white/85">{title}</p>
        <p className="text-[13px] leading-relaxed text-white/40">{body}</p>
      </div>
    </div>
  );
}
