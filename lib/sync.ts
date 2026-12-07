import type { SupabaseClient } from '@supabase/supabase-js';
import {
  fetchProblemDetails,
  fetchRecentAcSubmissions,
  fetchSessionUsername,
  fetchSubmissionCode,
  fetchSubmissionScan,
  type LeetCodeSubmission,
  type LeetCodeSubmissionRecord,
} from '@/lib/leetcode';

/**
 * LeetCode accepts SQL and pandas solutions too. Those land in the same
 * recent-accepted feed, but a DSA revision card for "Big Countries" is noise.
 * Only programming-language submissions become cards.
 */
const NON_PROGRAMMING_LANGUAGES = new Set([
  'mysql',
  'mssql',
  'oraclesql',
  'oracledb',
  'pandas',
  'postgresql',
  'sqlite',
]);

export interface SyncableProfile {
  id: string;
  leetcode_username: string | null;
  last_submission_id: string | null;
}

export interface SyncFailure {
  message: string;
}

export interface SyncProfileResult {
  newCards: number;
  /** Existing cards whose submission/code was refreshed. */
  refreshed: number;
  skipped: number;
  missingCode: number;
  /** New submissions found after the last sync marker. */
  scanned: number;
  /** Unique accepted programming problems still unimported (cap / truncation). */
  remaining: number;
  /** True when the authenticated submission history was used. */
  usedSession: boolean;
  /** True when the scan hit its page budget before reaching the marker. */
  truncated: boolean;
  failures: SyncFailure[];
}

export function isProgrammingLanguage(language: string | null | undefined): boolean {
  if (!language) return true;
  return !NON_PROGRAMMING_LANGUAGES.has(language.toLowerCase());
}

/** Fire and forget: ask the generation webhook to build the card content. */
export function triggerCardGeneration(cardId: string) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  const secret = process.env.CRON_SECRET;

  if (!baseUrl || !secret) return;

  fetch(baseUrl + '/api/webhooks/generate-card', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({ cardId }),
  }).catch((error) => console.error('Could not trigger card generation', error));
}

export interface SyncOptions {
  /** LeetCode session used to read submission history/code. Falls back to the env. */
  codeSession?: string | null;
  /** Safety cap on cards created in one sync. Defaults to 30. */
  maxImports?: number;
}

export interface ImportSubmissionOptions {
  codeSession?: string | null;
  /** Trigger card generation after saving. Defaults to true. */
  trigger?: boolean;
}

export interface ImportSubmissionResult {
  cardId: string | null;
  /** True when this submission created a card rather than refreshing one. */
  created: boolean;
  missingCode: boolean;
  error?: string;
}

/**
 * Save one accepted submission as a card (or refresh an existing one).
 * Shared by the incremental sync and the full-history importer.
 */
export async function importSubmission(
  supabase: SupabaseClient,
  userId: string,
  submission: LeetCodeSubmission,
  options: ImportSubmissionOptions = {}
): Promise<ImportSubmissionResult> {
  const codeSession = options.codeSession ?? process.env.LEETCODE_SESSION ?? null;

  try {
    const details = await fetchProblemDetails(submission.titleSlug);
    const problemId = Number.parseInt(details.questionId, 10);
    const solvedAtSeconds = Number.parseInt(submission.timestamp, 10);

    if (!Number.isFinite(problemId)) {
      return { cardId: null, created: false, missingCode: false, error: 'invalid LeetCode problem id' };
    }

    // Look up the existing card first. A re-sync must never knock a finished
    // card back to `pending` or regenerate it.
    const { data: existing } = await supabase
      .from('cards')
      .select('id, card_status, submitted_code')
      .eq('user_id', userId)
      .eq('problem_id', problemId)
      .maybeSingle();

    let submittedCode: string | null = null;
    try {
      submittedCode = await fetchSubmissionCode(submission.id, codeSession);
    } catch (error) {
      // The card is still useful without code, but Groq loses its best signal.
      console.error('Failed to fetch submitted code for ' + submission.id, error);
    }

    const needsGeneration =
      !existing || existing.card_status === 'pending' || existing.card_status === 'failed';

    const { data: card, error: insertError } = await supabase
      .from('cards')
      .upsert(
        {
          user_id: userId,
          problem_id: problemId,
          problem_title: details.title,
          problem_slug: details.titleSlug,
          difficulty: details.difficulty,
          lc_topic_tags: (details.topicTags || []).map((tag) => tag.name),
          submission_id: submission.id,
          // Never erase code that a previous run captured successfully.
          ...(submittedCode ? { submitted_code: submittedCode } : {}),
          language: submission.lang,
          solve_date: Number.isFinite(solvedAtSeconds)
            ? new Date(solvedAtSeconds * 1000).toISOString()
            : new Date().toISOString(),
          // Only reset status for new or unfinished cards; keep ready cards ready.
          ...(needsGeneration ? { card_status: 'pending' } : {}),
        },
        { onConflict: 'user_id,problem_id' }
      )
      .select('id')
      .single();

    if (insertError || !card) {
      return {
        cardId: null,
        created: false,
        missingCode: !submittedCode,
        error: insertError?.message ?? 'could not save card',
      };
    }

    if (options.trigger !== false && needsGeneration) {
      triggerCardGeneration(card.id);
    }

    return { cardId: card.id, created: !existing, missingCode: !submittedCode };
  } catch (error) {
    return {
      cardId: null,
      created: false,
      missingCode: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Import new accepted submissions for a single profile and queue card
 * generation. Safe to run repeatedly: progress is tracked with
 * `last_submission_id`.
 *
 * When a LeetCode session is available this scans the authenticated
 * submission history, which is not capped at 20 like the public feed. If the
 * session is stale it falls back to the public feed rather than failing.
 */
export async function syncProfile(
  supabase: SupabaseClient,
  profile: SyncableProfile,
  options: SyncOptions = {}
): Promise<SyncProfileResult> {
  if (!profile.leetcode_username) {
    throw new Error('No LeetCode username configured.');
  }

  const codeSession = options.codeSession ?? process.env.LEETCODE_SESSION ?? null;
  const maxImports = options.maxImports ?? 30;

  const result: SyncProfileResult = {
    newCards: 0,
    refreshed: 0,
    skipped: 0,
    missingCode: 0,
    scanned: 0,
    remaining: 0,
    usedSession: false,
    truncated: false,
    failures: [],
  };

  let activeCodeSession = codeSession;

  if (codeSession) {
    try {
      const sessionUsername = await fetchSessionUsername(codeSession);

      if (!sessionUsername) {
        result.failures.push({
          message: 'LeetCode session is invalid or expired; using the public feed.',
        });
        activeCodeSession = null;
      } else if (
        profile.leetcode_username.toLowerCase() !== sessionUsername.toLowerCase()
      ) {
        result.failures.push({
          message:
            'LeetCode session belongs to @' +
            sessionUsername +
            ', not @' +
            profile.leetcode_username +
            '. Using the public feed.',
        });
        activeCodeSession = null;
      }
    } catch {
      result.failures.push({
        message: 'Could not verify the LeetCode session; using the public feed.',
      });
      activeCodeSession = null;
    }
  }

  let scannedSubmissions: LeetCodeSubmissionRecord[] = [];
  let newestScannedId: string | null = null;

  if (activeCodeSession) {
    try {
      const scan = await fetchSubmissionScan(activeCodeSession, profile.last_submission_id, 500);
      scannedSubmissions = scan.submissions;
      newestScannedId = scan.newestId;
      result.usedSession = true;
      result.truncated = scan.truncated;

      if (scan.truncated) {
        result.failures.push({
          message:
            'More than 500 submissions changed since the last sync. Run Import full history to catch the rest.',
        });
      }
    } catch (error) {
      // A stale cookie should not break sync; the public feed still works.
      console.warn('Authenticated LeetCode scan failed; using the public feed', error);
      activeCodeSession = null;
    }
  }

  if (!result.usedSession) {
    const publicSubmissions = await fetchRecentAcSubmissions(profile.leetcode_username);
    for (const submission of publicSubmissions) {
      if (submission.id === profile.last_submission_id) break;
      scannedSubmissions.push({ ...submission, statusDisplay: 'Accepted' });
    }
    newestScannedId = scannedSubmissions[0]?.id ?? null;
  }

  result.scanned = scannedSubmissions.length;

  // Newest first: the most recent solve is imported even if the cap is hit.
  const seenSlugs = new Set<string>();
  const toImport: LeetCodeSubmissionRecord[] = [];

  for (const submission of scannedSubmissions) {
    if (submission.statusDisplay !== 'Accepted') continue;

    if (!isProgrammingLanguage(submission.lang)) {
      result.skipped += 1;
      continue;
    }

    if (seenSlugs.has(submission.titleSlug)) continue;
    seenSlugs.add(submission.titleSlug);
    toImport.push(submission);
  }

  let failed = false;
  let processed = 0;

  for (const submission of toImport) {
    if (processed >= maxImports) break;

    // Use the verified session only, so a cookie for another account can never
    // attach foreign code to this user's card.
    const outcome = await importSubmission(supabase, profile.id, submission, {
      codeSession: activeCodeSession,
    });

    if (outcome.error) {
      result.failures.push({ message: submission.titleSlug + ': ' + outcome.error });
      failed = true;
      break;
    }

    processed += 1;
    if (outcome.created) result.newCards += 1;
    else result.refreshed += 1;
    if (outcome.missingCode) result.missingCode += 1;
  }

  result.remaining = Math.max(0, toImport.length - processed);

  // Do not move the marker past a failure or a truncated scan, otherwise the
  // skipped submissions would never be retried by an incremental sync.
  const canAdvance = !failed && !result.truncated;
  const nextMarker = canAdvance
    ? newestScannedId ?? profile.last_submission_id
    : profile.last_submission_id;

  await supabase
    .from('profiles')
    .update({
      last_submission_id: nextMarker,
      last_sync_at: new Date().toISOString(),
    })
    .eq('id', profile.id);

  return result;
}
