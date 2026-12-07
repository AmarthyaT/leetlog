import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateCardContent } from '@/lib/generate';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Ready cards that already have submission code can be regenerated. */
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('cards')
    .select('id, problem_title')
    .eq('user_id', user.id)
    .eq('card_status', 'ready')
    .not('submitted_code', 'is', null)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Could not list cards to rebuild', error);
    return NextResponse.json({ error: 'Could not load your cards.' }, { status: 500 });
  }

  return NextResponse.json({ cards: data ?? [] });
}

/**
 * Rebuild one card's explanation from the code that is now stored on it. Used
 * after a code backfill, because cards generated before code capture only saw
 * a "code not available" placeholder.
 */
export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { cardId?: unknown } | null;
  const cardId = typeof body?.cardId === 'string' ? body.cardId : null;

  if (!cardId) {
    return NextResponse.json({ error: 'Missing cardId' }, { status: 400 });
  }

  const { data: card, error } = await supabase
    .from('cards')
    .select('id, card_status, submitted_code')
    .eq('id', cardId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('Could not load card to rebuild', error);
    return NextResponse.json({ error: 'Could not load this card.' }, { status: 500 });
  }

  if (!card) {
    return NextResponse.json({ error: 'Card not found' }, { status: 404 });
  }

  if (!card.submitted_code) {
    return NextResponse.json(
      { error: 'This card has no submitted code yet. Fetch the code first.' },
      { status: 400 }
    );
  }

  if (card.card_status !== 'ready') {
    return NextResponse.json({ error: 'This card is already being generated.' }, { status: 409 });
  }

  // Move it back to pending so the shared generator will pick it up.
  await supabase
    .from('cards')
    .update({ card_status: 'pending' })
    .eq('id', cardId)
    .eq('user_id', user.id);

  try {
    await generateCardContent(supabase, cardId);
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : 'Card generation failed.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
