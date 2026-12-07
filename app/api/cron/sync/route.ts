import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedInternalRequest } from '@/lib/internal-auth';
import { syncProfile, triggerCardGeneration } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isAuthorizedInternalRequest(request)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('id, leetcode_username, last_submission_id')
    .not('leetcode_username', 'is', null)
    .limit(50);

  if (profileError || !profiles) {
    return NextResponse.json({ error: profileError?.message }, { status: 500 });
  }

  let processed = 0;
  let newCards = 0;
  let skipped = 0;
  let missingCode = 0;
  const failures: { username: string; message: string }[] = [];

  for (const profile of profiles) {
    const username = profile.leetcode_username ?? 'unknown';
    try {
      const result = await syncProfile(supabase, profile);
      processed += 1;
      newCards += result.newCards;
      skipped += result.skipped;
      missingCode += result.missingCode;
      failures.push(...result.failures.map((failure) => ({ username, message: failure.message })));
      await new Promise((resolve) => setTimeout(resolve, 500));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ username, message });
      console.error('Failed to sync for ' + username, error);
    }
  }

  // Re-run generation for cards whose webhook was dropped, or whose Groq call
  // failed. Only touch cards older than 5 minutes so fresh work is not duplicated.
  const retryCutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data: retryCards } = await supabase
    .from('cards')
    .select('id')
    .in('card_status', ['pending', 'failed'])
    .lt('created_at', retryCutoff)
    .limit(10);

  for (const card of retryCards || []) {
    triggerCardGeneration(card.id);
  }

  return NextResponse.json({
    processed,
    newCards,
    skipped,
    missingCode,
    retried: retryCards?.length || 0,
    ...(failures.length > 0 ? { failures } : {}),
  });
}
