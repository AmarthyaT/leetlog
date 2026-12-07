import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateCardContent } from '@/lib/generate';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PENDING_STATUSES = ['pending', 'failed'];

async function countPending(userId: string) {
  const supabase = createClient();
  const { count } = await supabase
    .from('cards')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('card_status', PENDING_STATUSES);

  return count ?? 0;
}

/** How many imported cards are still waiting for an explanation. */
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({ pending: await countPending(user.id) });
}

/**
 * Generate the next pending card for the signed-in user. Called one card at a
 * time from Settings so a bulk history import does not flood Groq's rate
 * limit with dozens of concurrent generations.
 */
export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: card, error } = await supabase
    .from('cards')
    .select('id')
    .eq('user_id', user.id)
    .in('card_status', PENDING_STATUSES)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Could not find a pending card', error);
    return NextResponse.json({ error: 'Could not find a pending card.' }, { status: 500 });
  }

  if (!card) {
    return NextResponse.json({ processed: 0, remaining: 0 });
  }

  try {
    await generateCardContent(supabase, card.id);
  } catch (caught) {
    const remaining = await countPending(user.id);
    return NextResponse.json({
      processed: 0,
      remaining,
      error: caught instanceof Error ? caught.message : 'Card generation failed.',
    });
  }

  return NextResponse.json({ processed: 1, remaining: await countPending(user.id) });
}
