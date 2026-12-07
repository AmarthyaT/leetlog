import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { syncProfile } from '@/lib/sync';
import { getLeetCodeSession } from '@/lib/leetcode-session';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Sync the signed-in user's LeetCode submissions on demand.
 * Unlike /api/cron/sync this is authorised by the user's session, not CRON_SECRET.
 */
export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, leetcode_username, last_submission_id')
    .eq('id', user.id)
    .single();

  if (error || !profile) {
    return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
  }

  if (!profile.leetcode_username) {
    return NextResponse.json(
      { error: 'Add your LeetCode username in Settings first.' },
      { status: 400 }
    );
  }

  try {
    const result = await syncProfile(supabase, profile, { codeSession: getLeetCodeSession() });
    return NextResponse.json({
      newCards: result.newCards,
      refreshed: result.refreshed,
      skipped: result.skipped,
      missingCode: result.missingCode,
      scanned: result.scanned,
      remaining: result.remaining,
      usedSession: result.usedSession,
      truncated: result.truncated,
      failures: result.failures,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : 'Sync failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
