import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { LEETCODE_SESSION_COOKIE, getLeetCodeSessionSource } from '@/lib/leetcode-session';

export const dynamic = 'force-dynamic';

/** Report whether code capture is configured, without exposing the cookie. */
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({ source: getLeetCodeSessionSource() });
}

/** Store (or clear) the LeetCode session used to fetch submission code. */
export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { session?: unknown } | null;
  const raw = typeof body?.session === 'string' ? body.session.trim() : '';

  if (raw.length === 0) {
    cookies().delete(LEETCODE_SESSION_COOKIE);
    return NextResponse.json({ source: getLeetCodeSessionSource() });
  }

  // LeetCode session values are URL-safe base64. Reject anything that would
  // break out of the Cookie header so a pasted blob can't inject headers.
  if (!/^[\x21-\x7e]+$/.test(raw)) {
    return NextResponse.json(
      { error: 'That does not look like a LeetCode session cookie.' },
      { status: 400 }
    );
  }

  cookies().set(LEETCODE_SESSION_COOKIE, raw, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });

  return NextResponse.json({ source: getLeetCodeSessionSource() });
}
