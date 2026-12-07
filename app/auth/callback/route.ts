import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * Only allow same-origin, absolute paths as the post-login destination.
 * `//evil.com`, `/\evil.com` and `https://evil.com` must never be treated as
 * a relative path, otherwise this becomes an open redirect.
 */
function safeNext(value: string | null): string {
  if (!value) return '/dashboard';
  if (!value.startsWith('/')) return '/dashboard';
  if (value.startsWith('//') || value.startsWith('/\\')) return '/dashboard';
  // Reject backslashes and control characters anywhere in the path so a
  // crafted `next` cannot smuggle a CR/LF into the Location header.
  if (/[\\\x00-\x1f\x7f]/.test(value)) return '/dashboard';
  return value;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));

  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(origin + next);
    }
  }

  return NextResponse.redirect(origin + '/login?error=auth');
}
