import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateCardContent } from '@/lib/generate';
import { isAuthorizedInternalRequest } from '@/lib/internal-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isAuthorizedInternalRequest(request)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { cardId?: unknown } | null;
  const cardId = body?.cardId;

  if (typeof cardId !== 'string' || cardId.length === 0) {
    return NextResponse.json({ error: 'Missing cardId' }, { status: 400 });
  }

  const supabase = createAdminClient();

  try {
    const outcome = await generateCardContent(supabase, cardId);

    if (outcome === 'skipped') {
      return NextResponse.json({ status: 'Already processed' });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Groq generation failed', error);

    if (message === 'Card not found') {
      return NextResponse.json({ error: message }, { status: 404 });
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
