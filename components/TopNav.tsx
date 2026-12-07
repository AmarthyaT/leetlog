'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarClock, LayoutDashboard, LogOut, Settings, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

interface TopNavProps {
  email?: string | null;
  active: 'dashboard' | 'activity' | 'settings';
}

const links = [
  { href: '/dashboard', label: 'Review', icon: LayoutDashboard, key: 'dashboard' },
  { href: '/activity', label: 'Activity', icon: CalendarClock, key: 'activity' },
  { href: '/settings', label: 'Settings', icon: Settings, key: 'settings' },
] as const;

export function TopNav({ email, active }: TopNavProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    const supabase = createClient();

    // Remove the httpOnly LeetCode session too, so the next person to sign in
    // on this browser cannot inherit the previous user's LeetCode credentials.
    try {
      await fetch('/api/leetcode-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: '' }),
      });
    } catch {
      // Sign-out should still succeed if clearing the cookie fails.
    }

    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#08080b]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/dashboard" className="group flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_24px_-10px_rgba(139,92,246,0.9)]">
            <Sparkles className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-white">
            Leet<span className="text-white/50">Log</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1 sm:flex">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = active === link.key;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition',
                  isActive
                    ? 'bg-white/[0.08] text-white shadow-sm'
                    : 'text-white/50 hover:text-white'
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={2} />
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {email && (
            <span className="hidden max-w-[180px] truncate text-xs text-white/40 md:block">
              {email}
            </span>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            title="Sign out"
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-white/50 transition hover:border-white/15 hover:text-white disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      <nav className="flex w-full gap-1 border-t border-white/[0.06] px-4 py-2 sm:hidden">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = active === link.key;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition',
                isActive ? 'bg-white/[0.08] text-white' : 'text-white/50'
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={2} />
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
