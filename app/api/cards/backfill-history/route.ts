import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchSubmissionPage } from '@/lib/leetcode';
import { getLeetCodeSession, verifySessionOwner } from '@/lib/leetcode-session';
import { importSubmission, isProgrammingLanguage } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PAGE_SIZE = 20;
/** Keep each call small so Groq's free-tier rate limit can keep up. */
const MAX_IMPORTS_PER_CALL = 5;

/**
 * Import older accepted submissions from the signed-in user's full LeetCode
 * history. The public `recentAcSubmissionList` only returns the latest 20, so
 * this requires the session cookie configured in Settings.
 *
 * The client pages through this endpoint, passing `nextOffset` until
 * `hasNext` is false.
 */
export async function POST(request: Request) {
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
          'Full-history import needs your LeetCode session. Paste it in Settings → Code capture first.',
      },
      { status: 400 }
    );
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('leetcode_username')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile?.leetcode_username) {
    return NextResponse.json(
      { error: 'Add your LeetCode username in Settings first.' },
      { status: 400 }
    );
  }

  const ownership = await verifySessionOwner(session, profile.leetcode_username);
  if (!ownership.ok) {
    return NextResponse.json(
      {
        error: ownership.actual
          ? `This LeetCode session belongs to @${ownership.actual}, not @${profile?.leetcode_username}. Paste the session for your own account.`
          : 'This LeetCode session is expired or invalid. Paste a fresh session in Settings → Code capture.',
      },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as { offset?: unknown } | null;
  const requested = Number(body?.offset);
  const offset =
    Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), 5000) : 0;

  let page;
  try {
    page = await fetchSubmissionPage(session, offset, PAGE_SIZE);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not read your submission history.' },
      { status: 502 }
    );
  }

  if (page.submissions.length === 0) {
    return NextResponse.json({
      scanned: 0,
      imported: 0,
      skipped: 0,
      failures: [],
      hasNext: false,
      nextOffset: offset,
    });
  }

  const { data: existing, error: existingError } = await supabase
    .from('cards')
    .select('problem_slug')
    .eq('user_id', user.id);

  if (existingError) {
    console.error('Could not load existing cards', existingError);
    return NextResponse.json({ error: 'Could not read your cards.' }, { status: 500 });
  }

  const known = new Set((existing ?? []).map((card) => card.problem_slug));
  const seen = new Set<string>();
  const failures: { message: string }[] = [];

  let imported = 0;
  let skipped = 0;
  let consumed = 0;

  for (const submission of page.submissions) {
    consumed += 1;

    if (submission.statusDisplay !== 'Accepted' || !isProgrammingLanguage(submission.lang)) {
      skipped += 1;
      continue;
    }

    if (seen.has(submission.titleSlug)) {
      skipped += 1;
      continue;
    }
    seen.add(submission.titleSlug);

    if (known.has(submission.titleSlug)) {
      skipped += 1;
      continue;
    }

    if (imported >= MAX_IMPORTS_PER_CALL) {
      // Leave this submission for the next call.
      consumed -= 1;
      break;
    }

    const outcome = await importSubmission(supabase, user.id, submission, {
      codeSession: session,
      // Generation runs one card at a time from Settings after the import so a
      // full history does not overwhelm the Groq rate limit.
      trigger: false,
    });

    if (outcome.error) {
      failures.push({ message: submission.titleSlug + ': ' + outcome.error });
    } else {
      imported += 1;
      known.add(submission.titleSlug);
    }
  }

  const hasNext = page.hasNext || consumed < page.submissions.length;

  return NextResponse.json({
    scanned: consumed,
    imported,
    skipped,
    failures,
    hasNext,
    nextOffset: offset + consumed,
  });
}
