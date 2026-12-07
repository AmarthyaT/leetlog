import type { SupabaseClient } from '@supabase/supabase-js';
import { generateEssenceCard } from '@/lib/groq';

export type GenerateCardOutcome = 'ready' | 'skipped';

/** Turn provider errors into something safe and useful to show a user. */
function friendlyGenerationError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('429') || /rate limit/i.test(message)) {
    return 'Groq rate limit reached. Wait a minute, then generate the remaining cards again.';
  }
  if (/401|403|invalid api key|unauthorized/i.test(message)) {
    return 'The Groq API key was rejected. Check it in Settings.';
  }
  if (/No Groq API key/i.test(message)) {
    return 'No Groq API key configured. Add your own key in Settings to generate explanations.';
  }
  return 'Card generation failed. Please try again in a minute.';
}

/**
 * Turn one pending/failed card into a ready revision card. Shared by the
 * internal generation webhook (cron) and the session-authorized endpoint the
 * settings screen uses after a bulk history import.
 */
export async function generateCardContent(
  supabase: SupabaseClient,
  cardId: string
): Promise<GenerateCardOutcome> {
  const { data: card, error } = await supabase
    .from('cards')
    .select('*')
    .eq('id', cardId)
    .single();

  if (error || !card) {
    throw new Error('Card not found');
  }

  if (card.card_status !== 'pending' && card.card_status !== 'failed') {
    return 'skipped';
  }

  await supabase.from('cards').update({ card_status: 'generating' }).eq('id', cardId);

  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('groq_api_key')
      .eq('id', card.user_id)
      .maybeSingle();

    const apiKey = profile?.groq_api_key || process.env.GROQ_API_KEY;

    if (!apiKey) {
      throw new Error('No Groq API key configured for this user.');
    }

    const generated = await generateEssenceCard(
      apiKey,
      card.problem_title,
      card.problem_id,
      card.difficulty,
      card.lc_topic_tags || [],
      card.language || 'unknown',
      card.submitted_code
    );

    await supabase
      .from('cards')
      .update({
        card_status: 'ready',
        pattern_tags: generated.pattern_tags,
        core_intuition: generated.core_intuition,
        approach_summary: generated.approach_summary,
        optimal_approach: generated.optimal_approach,
        time_complexity: generated.time_complexity,
        space_complexity: generated.space_complexity,
        gotchas: generated.gotchas,
        struggle_assessment: generated.struggle_assessment,
      })
      .eq('id', cardId);

    return 'ready';
  } catch (error) {
    console.error('Card generation failed for ' + cardId, error);
    await supabase.from('cards').update({ card_status: 'failed' }).eq('id', cardId);
    throw new Error(friendlyGenerationError(error));
  }
}
