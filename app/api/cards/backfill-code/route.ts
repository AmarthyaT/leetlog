import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchSubmissionCode } from '@/lib/leetcode';
import { getLeetCodeSession, getLeetCodeSessionSource } from '@/lib/leetcode-session';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Status for the settings screen: can we fetch code, and how many cards are
 * still missing it?
 */
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { count, error } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('card_status', 'ready')
    .is('submitted_code', null)
    .not('submission_id', 'is', null);

  if (error) {
    console.error('Could not read code status', error);
    return NextResponse.json({ error: 'Could not read code status.' }, { status: 500 });
  }

  const { count: pending } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .in('card_status', ['pending', 'failed']);

  const { count: readyWithCode } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('card_status', 'ready')
    .not('submitted_code', 'is', null);

  return NextResponse.json({
    codeEnabled: Boolean(getLeetCodeSessionSource()),
    source: getLeetCodeSessionSource(),
    missing: count ?? 0,
    pending: pending ?? 0,
    readyWithCode: readyWithCode ?? 0,
  });
}

/**
 * Backfill solution code for cards imported before code capture was enabled.
 * LeetCode only returns submission code to an authenticated session, so this
 * is a no-op until LEETCODE_SESSION is configured.
 */
export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const session = getLeetCodeSession();
  if (!session) {
    return NextResponse.json(
      {
        error:
          'Code capture is off. Paste your LEETCODE_SESSION cookie in Settings → Code capture, then try again.',
        codeEnabled: false,
      },
      { status: 400 }
    );
  }

  const { data: cards, error } = await supabase
    .from('cards')
    .select('id, submission_id')
    .eq('user_id', user.id)
    .eq('card_status', 'ready')
    .is('submitted_code', null)
    .not('submission_id', 'is', null)
    .limit(30);

  if (error) {
    console.error('Could not load cards for code backfill', error);
    return NextResponse.json({ error: 'Could not load your cards.' }, { status: 500 });
  }

  let updated = 0;
  let noCode = 0;
  const failures: string[] = [];

  for (const card of cards ?? []) {
    try {
      const code = await fetchSubmissionCode(card.submission_id, session);
      if (!code) {
        noCode += 1;
        continue;
      }

      const { error: updateError } = await supabase
        .from('cards')
        .update({ submitted_code: code })
        .eq('id', card.id)
        .eq('user_id', user.id);

      if (updateError) {
        failures.push(updateError.message);
      } else {
        updated += 1;
      }
    } catch (caught) {
      failures.push(caught instanceof Error ? caught.message : String(caught));
    }

    // Stay well under LeetCode's rate limits on small backfills.
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const { count: remaining } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('card_status', 'ready')
    .is('submitted_code', null)
    .not('submission_id', 'is', null);

  return NextResponse.json({
    codeEnabled: true,
    updated,
    noCode,
    remaining: remaining ?? 0,
    failures,
  });
}
