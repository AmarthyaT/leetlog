import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchSolvedProblems, fetchSubmissionScan } from '@/lib/leetcode';
import { getLeetCodeSession, verifySessionOwner } from '@/lib/leetcode-session';
import { isProgrammingLanguage } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Audit the card collection against LeetCode.
 *
 * LeetCode's public feed only exposes the latest 20 submissions, which cannot
 * prove that older solves were imported. The authenticated solved-status list
 * returns every solved problem, and the submission history tells us which of
 * those were solved in a real programming language (SQL/pandas are skipped).
 */
export async function GET() {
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
          'Sync verification needs your LeetCode session. Paste it in Settings → Code capture first.',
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

  let solved;
  let scan;
  try {
    solved = await fetchSolvedProblems(session);
    scan = await fetchSubmissionScan(session, null, 400);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not read your solved problems.' },
      { status: 502 }
    );
  }

  // Which languages did this user actually use for each solved problem?
  const languagesBySlug = new Map<string, Set<string>>();
  const acceptedSlugs = new Set<string>();

  for (const submission of scan.submissions) {
    if (submission.statusDisplay !== 'Accepted') continue;
    acceptedSlugs.add(submission.titleSlug);
    const languages = languagesBySlug.get(submission.titleSlug) ?? new Set<string>();
    languages.add(submission.lang.toLowerCase());
    languagesBySlug.set(submission.titleSlug, languages);
  }

  function isDsaProblem(titleSlug: string): boolean {
    const languages = languagesBySlug.get(titleSlug);
    // Older than the scan window: assume it is a normal DSA solve.
    if (!languages) return true;
    for (const language of Array.from(languages)) {
      if (isProgrammingLanguage(language)) return true;
    }
    return false;
  }

  const dsaSolved = solved.filter((problem) => isDsaProblem(problem.titleSlug));
  const skippedNonProgramming = solved.length - dsaSolved.length;

  const { data: cards, error } = await supabase
    .from('cards')
    .select('problem_slug')
    .eq('user_id', user.id);

  if (error) {
    console.error('Could not load cards for coverage', error);
    return NextResponse.json({ error: 'Could not load your cards.' }, { status: 500 });
  }

  const known = new Set((cards ?? []).map((card) => card.problem_slug));
  const missing = dsaSolved.filter((problem) => !known.has(problem.titleSlug));

  // Recent focus: problems solved in the newest submissions.
  const recentSubmissions = scan.submissions.slice(0, 200);
  const recentProgramming = new Set<string>();
  for (const submission of recentSubmissions) {
    if (submission.statusDisplay !== 'Accepted') continue;
    if (!isProgrammingLanguage(submission.lang)) continue;
    recentProgramming.add(submission.titleSlug);
  }

  const recentMissing = Array.from(recentProgramming).filter((slug) => !known.has(slug));

  return NextResponse.json({
    solvedTotal: solved.length,
    dsaSolved: dsaSolved.length,
    withCards: dsaSolved.length - missing.length,
    skippedNonProgramming,
    missingCount: missing.length,
    missing: missing.slice(0, 100).map((problem) => ({
      title: problem.title,
      titleSlug: problem.titleSlug,
      difficulty: problem.difficulty,
    })),
    recentScanned: recentSubmissions.length,
    recentAcceptedProgramming: recentProgramming.size,
    recentMissing,
    newestSubmissionId: scan.newestId,
    acceptedSubmissionsScanned: acceptedSlugs.size,
  });
}
