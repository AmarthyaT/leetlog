'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Check, Code2, KeyRound, Loader2, UserRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { CodeCapturePanel } from '@/components/CodeCapturePanel';
import { TopNav } from '@/components/TopNav';
import { cn } from '@/lib/utils';

interface ProfileForm {
  leetcode_username: string;
  email: string;
  email_notifications: boolean;
  whatsapp_notifications: boolean;
  whatsapp_number: string;
  whatsapp_api_key: string;
  notification_day: string;
  groq_api_key: string;
}

const EMPTY_PROFILE: ProfileForm = {
  leetcode_username: '',
  email: '',
  email_notifications: false,
  whatsapp_notifications: false,
  whatsapp_number: '',
  whatsapp_api_key: '',
  notification_day: 'sunday',
  groq_api_key: '',
};

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export default function SettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileForm>(EMPTY_PROFILE);
  const [saved, setSaved] = useState<ProfileForm>(EMPTY_PROFILE);
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace('/login');
        return;
      }

      setEmail(user.email ?? null);

      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();

      if (cancelled) return;

      const next: ProfileForm = {
        leetcode_username: data?.leetcode_username ?? '',
        email: data?.email ?? user.email ?? '',
        email_notifications: Boolean(data?.email_notifications),
        whatsapp_notifications: Boolean(data?.whatsapp_notifications),
        whatsapp_number: data?.whatsapp_number ?? '',
        whatsapp_api_key: data?.whatsapp_api_key ?? '',
        notification_day: data?.notification_day ?? 'sunday',
        groq_api_key: data?.groq_api_key ?? '',
      };

      setProfile(next);
      setSaved(next);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const dirty = useMemo(
    () => JSON.stringify(profile) !== JSON.stringify(saved),
    [profile, saved]
  );

  useEffect(() => {
    if (loading) return;
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const target = document.getElementById(hash);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading]);

  function update<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
    setMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace('/login');
      return;
    }

    const username = profile.leetcode_username.trim();

    const { error: saveError } = await supabase.from('profiles').upsert({
      id: user.id,
      ...profile,
      leetcode_username: username || null,
    });

    if (saveError) {
      const isTaken =
        saveError.code === '23505' && saveError.message.includes('leetcode_username');

      setError(
        isTaken
          ? 'That LeetCode username is already linked to another account. Sign in to that account, or use a different username.'
          : saveError.message
      );
    } else {
      const next = { ...profile, leetcode_username: username };
      setProfile(next);
      setSaved(next);
      setMessage('Settings saved.');
    }

    setSaving(false);
  }

  return (
    <>
      <TopNav email={email} active="settings" />

      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-8 sm:px-6 sm:pt-10">
        <header className="mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="label">Preferences</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Settings</h1>
            <p className="mt-2 text-sm text-white/45">Sync, notifications and card generation.</p>
          </div>
          <Link href="/dashboard" className="btn-ghost hidden sm:inline-flex">
            Back to review
          </Link>
        </header>

        {loading ? (
          <div className="panel flex items-center gap-3 p-6 text-sm text-white/40">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            Loading settings…
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Section
              icon={<UserRound className="h-4 w-4" strokeWidth={2} />}
              title="LeetCode sync"
              description="We import your accepted submissions from this public profile."
            >
              <label className="block">
                <span className="label mb-1.5 block">Username</span>
                <input
                  value={profile.leetcode_username}
                  onChange={(event) => update('leetcode_username', event.target.value)}
                  className="field"
                  placeholder="your-leetcode-username"
                  spellCheck={false}
                />
              </label>
            </Section>

            <div id="code-capture" className="scroll-mt-24">
              <Section
                icon={<Code2 className="h-4 w-4" strokeWidth={2} />}
                title="Code capture"
                description="Show the solution you actually wrote on each revision card."
              >
                <CodeCapturePanel />
              </Section>
            </div>

            <Section
              icon={<Bell className="h-4 w-4" strokeWidth={2} />}
              title="Notifications"
              description="A weekly digest of the cards waiting for you."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label mb-1.5 block">Notification email</span>
                  <input
                    type="email"
                    value={profile.email}
                    onChange={(event) => update('email', event.target.value)}
                    className="field"
                    placeholder="you@example.com"
                  />
                </label>

                <label className="block">
                  <span className="label mb-1.5 block">Digest day</span>
                  <select
                    value={profile.notification_day}
                    onChange={(event) => update('notification_day', event.target.value)}
                    className="field"
                  >
                    {DAYS.map((day) => (
                      <option key={day} value={day}>
                        {day.charAt(0).toUpperCase() + day.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-4 space-y-2.5">
                <Switch
                  label="Email digest"
                  checked={profile.email_notifications}
                  onChange={(value) => update('email_notifications', value)}
                />
                <Switch
                  label="WhatsApp digest"
                  checked={profile.whatsapp_notifications}
                  onChange={(value) => update('whatsapp_notifications', value)}
                />
              </div>

              {profile.whatsapp_notifications && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label mb-1.5 block">WhatsApp number</span>
                    <input
                      value={profile.whatsapp_number}
                      onChange={(event) => update('whatsapp_number', event.target.value)}
                      className="field"
                      placeholder="+15551234567"
                    />
                  </label>

                  <label className="block">
                    <span className="label mb-1.5 block">CallMeBot API key</span>
                    <input
                      type="password"
                      value={profile.whatsapp_api_key}
                      onChange={(event) => update('whatsapp_api_key', event.target.value)}
                      className="field"
                      placeholder="Optional"
                    />
                  </label>
                </div>
              )}
            </Section>

            <Section
              icon={<KeyRound className="h-4 w-4" strokeWidth={2} />}
              title="Card generation"
              description="Bring your own Groq key, or leave this empty to use the server key."
            >
              <label className="block">
                <span className="label mb-1.5 block">Groq API key</span>
                <input
                  type="password"
                  value={profile.groq_api_key}
                  onChange={(event) => update('groq_api_key', event.target.value)}
                  className="field font-mono"
                  placeholder="gsk_…"
                  spellCheck={false}
                />
              </label>
            </Section>

            {message && (
              <p className="flex items-center gap-2 text-sm text-emerald-300">
                <Check className="h-4 w-4" strokeWidth={2.4} />
                {message}
              </p>
            )}
            {error && <p className="text-sm text-rose-300">{error}</p>}

            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.07] bg-[#08080b]/90 backdrop-blur-xl sm:hidden">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-xs text-white/40">{dirty ? 'Unsaved changes' : 'All saved'}</span>
                <button type="submit" disabled={saving || !dirty} className="btn-primary">
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>

            <div className="hidden items-center justify-end gap-3 pt-2 sm:flex">
              <span className="text-xs text-white/30">{dirty ? 'Unsaved changes' : 'Everything is saved'}</span>
              <button type="submit" disabled={saving || !dirty} className="btn-primary">
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </form>
        )}
      </main>
    </>
  );
}

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-indigo-300">
          {icon}
        </span>
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-white/35">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-left transition hover:border-white/[0.12]"
    >
      <span className="text-sm text-white/70">{label}</span>
      <span
        className={cn(
          'relative h-5 w-9 rounded-full transition',
          checked ? 'bg-primary' : 'bg-white/10'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
            checked ? 'left-[1.15rem]' : 'left-0.5'
          )}
        />
      </span>
    </button>
  );
}
