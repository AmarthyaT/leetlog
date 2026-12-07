import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { scheduleCard, toFsrsCard, toCardUpdate, type CardFsrsRow, type Rating } from '@/lib/fsrs';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { cardId?: unknown; rating?: unknown; timeSpentSeconds?: unknown }
    | null;

  const cardId = body?.cardId;
  const rating = Number(body?.rating);

  if (typeof cardId !== 'string' || !Number.isInteger(rating) || rating < 1 || rating > 4) {
    return NextResponse.json({ error: 'Invalid cardId or rating' }, { status: 400 });
  }

  const { data: card, error } = await supabase
    .from('cards')
    .select('*')
    .eq('id', cardId)
    .eq('user_id', user.id)
    .single();

  if (error || !card) {
    return NextResponse.json({ error: 'Card not found' }, { status: 404 });
  }

  if (card.card_status !== 'ready') {
    return NextResponse.json({ error: 'Card is not ready for review' }, { status: 400 });
  }

  const scheduled = scheduleCard(toFsrsCard(card as CardFsrsRow), rating as Rating);

  const { error: updateError } = await supabase
    .from('cards')
    .update(toCardUpdate(scheduled))
    .eq('id', cardId)
    .eq('user_id', user.id);

  if (updateError) {
    console.error('Could not update card after review', updateError);
    return NextResponse.json({ error: 'Could not save your review.' }, { status: 500 });
  }

  // Clamp to one day so a malformed client cannot overflow the integer column.
  const rawTime = body?.timeSpentSeconds;
  const timeSpentSeconds =
    typeof rawTime === 'number' && Number.isFinite(rawTime) && rawTime >= 0
      ? Math.min(Math.round(rawTime), 86_400)
      : null;

  await supabase.from('review_logs').insert({
    card_id: cardId,
    user_id: user.id,
    rating,
    time_spent_seconds: timeSpentSeconds,
  });

  return NextResponse.json({
    due_date: scheduled.due_date.toISOString(),
    fsrs_stability: scheduled.stability,
    fsrs_difficulty: scheduled.difficulty,
    fsrs_state: scheduled.state,
  });
}
