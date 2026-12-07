import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendWeeklyDigestEmail } from '@/lib/notifications/email';
import { sendWhatsAppMessage, buildWhatsAppDigestMessage } from '@/lib/notifications/whatsapp';
import { getDueCards } from '@/lib/fsrs';
import { isAuthorizedInternalRequest } from '@/lib/internal-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export async function GET(request: Request) {
  if (!isAuthorizedInternalRequest(request)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .or('email_notifications.eq.true,whatsapp_notifications.eq.true');

  if (profileError || !profiles) {
    return NextResponse.json({ error: profileError?.message }, { status: 500 });
  }

  const today = new Date().getDay();
  let sent = 0;

  for (const profile of profiles) {
    try {
      const preferredDay = (profile.notification_day || 'sunday').toLowerCase();
      if (today !== DAYS[preferredDay]) continue;

      const { data: cards } = await supabase
        .from('cards')
        .select('*')
        .eq('user_id', profile.id)
        .eq('card_status', 'ready');

      if (!cards || cards.length === 0) continue;

      const dueCards = getDueCards(cards);
      if (dueCards.length === 0) continue;

      const patternStats: Record<string, { count: number; ratingSum: number }> = {};
      for (const card of cards) {
        if (card.pattern_tags && card.pattern_tags[0]) {
          const pattern = card.pattern_tags[0];
          if (!patternStats[pattern]) patternStats[pattern] = { count: 0, ratingSum: 0 };
          patternStats[pattern].count++;
          patternStats[pattern].ratingSum += card.fsrs_stability > 2 ? 3 : 1;
        }
      }

      let weakPattern = 'None';
      let minRating = 5;
      const breakdown = [];
      for (const pattern in patternStats) {
        const average = patternStats[pattern].ratingSum / patternStats[pattern].count;
        breakdown.push({
          name: pattern,
          count: patternStats[pattern].count,
          rating: average.toFixed(1),
        });
        if (average < minRating) {
          minRating = average;
          weakPattern = pattern;
        }
      }

      const digestData = {
        name: profile.leetcode_username || 'User',
        dueCount: dueCards.length,
        streak: 0,
        weakPattern,
        weakPatternRating: minRating === 5 ? 'N/A' : minRating.toFixed(1),
        topProblems: dueCards.slice(0, 3).map((card) => ({
          title: card.problem_title,
          difficulty: card.difficulty || 'Unknown',
          pattern: (card.pattern_tags && card.pattern_tags[0]) || 'Unknown',
          daysOverdue: Math.floor(
            (Date.now() - new Date(card.due_date).getTime()) / (1000 * 3600 * 24)
          ),
        })),
        patternBreakdown: breakdown,
      };

      if (profile.email_notifications) {
        let email = profile.email as string | null;

        if (!email) {
          const { data: userData } = await supabase.auth.admin.getUserById(profile.id);
          email = userData.user?.email ?? null;
        }

        if (email) {
          try {
            await sendWeeklyDigestEmail(email, digestData);
            await supabase.from('notification_logs').insert({
              user_id: profile.id,
              type: 'weekly_digest',
              channel: 'email',
              status: 'sent',
            });
            sent++;
          } catch (error) {
            console.error('Email send failed:', error);
            await supabase.from('notification_logs').insert({
              user_id: profile.id,
              type: 'weekly_digest',
              channel: 'email',
              status: 'failed',
            });
          }
        }
      }

      if (
        profile.whatsapp_notifications &&
        profile.whatsapp_number &&
        profile.whatsapp_api_key
      ) {
        try {
          const message = buildWhatsAppDigestMessage(digestData);
          const ok = await sendWhatsAppMessage(
            profile.whatsapp_number,
            profile.whatsapp_api_key,
            message
          );
          await supabase.from('notification_logs').insert({
            user_id: profile.id,
            type: 'weekly_digest',
            channel: 'whatsapp',
            status: ok ? 'sent' : 'failed',
          });
          if (ok) sent++;
        } catch (error) {
          console.error('WhatsApp send failed:', error);
          await supabase.from('notification_logs').insert({
            user_id: profile.id,
            type: 'weekly_digest',
            channel: 'whatsapp',
            status: 'failed',
          });
        }
      }
    } catch (error) {
      console.error('Digest failed for profile ' + profile.id, error);
    }
  }

  return NextResponse.json({ success: true, sent });
}
