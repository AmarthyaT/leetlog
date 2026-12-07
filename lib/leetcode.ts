export interface LeetCodeSubmission {
  id: string;
  title: string;
  titleSlug: string;
  timestamp: string;
  lang: string;
}

export interface LeetCodeProblem {
  questionId: string;
  title: string;
  titleSlug: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topicTags: { name: string }[];
  content: string;
}

const API_URL = 'https://leetcode.com/graphql';

const REQUEST_HEADERS = {
  'Content-Type': 'application/json',
  Referer: 'https://leetcode.com/',
  Origin: 'https://leetcode.com',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

async function leetcodeQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  options: { revalidate?: number } = {}
): Promise<T> {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: REQUEST_HEADERS,
    body: JSON.stringify({ query, variables }),
    ...(options.revalidate !== undefined
      ? { next: { revalidate: options.revalidate } }
      : { cache: 'no-store' as RequestCache }),
  });

  if (!response.ok) {
    throw new Error('LeetCode API error: HTTP ' + response.status + ' ' + response.statusText);
  }

  const result = (await response.json()) as GraphQLResponse<T>;

  if (result.errors && result.errors.length > 0) {
    throw new Error('LeetCode API error: ' + result.errors[0].message);
  }

  if (!result.data) {
    throw new Error('LeetCode API returned no data.');
  }

  return result.data;
}

export interface LeetCodeSubmissionRecord extends LeetCodeSubmission {
  statusDisplay: string;
}

export async function fetchRecentAcSubmissions(
  username: string,
  limit: number = 20
): Promise<LeetCodeSubmission[]> {
  const query = `
    query recentAcSubmissions($username: String!, $limit: Int!) {
      recentAcSubmissionList(username: $username, limit: $limit) {
        id
        title
        titleSlug
        timestamp
        lang
      }
    }
  `;

  const data = await leetcodeQuery<{ recentAcSubmissionList: LeetCodeSubmission[] | null }>(
    query,
    { username, limit }
  );

  return data.recentAcSubmissionList || [];
}

/**
 * One page of the signed-in user's full submission history. Unlike the public
 * `recentAcSubmissionList` (capped at 20), this can page through everything.
 * Requires a LeetCode session; returns an empty page without one.
 */
export async function fetchSubmissionPage(
  session: string | null | undefined,
  offset: number,
  limit: number = 20
): Promise<{ submissions: LeetCodeSubmissionRecord[]; hasNext: boolean }> {
  if (!session) return { submissions: [], hasNext: false };

  const query = `
    query submissionList($offset: Int!, $limit: Int!) {
      submissionList(offset: $offset, limit: $limit) {
        hasNext
        submissions {
          id
          title
          titleSlug
          timestamp
          statusDisplay
          lang
        }
      }
    }
  `;

  const csrf = process.env.LEETCODE_CSRF_TOKEN;
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      ...REQUEST_HEADERS,
      Cookie: ['LEETCODE_SESSION=' + session, csrf ? 'csrftoken=' + csrf : null]
        .filter(Boolean)
        .join('; '),
    },
    body: JSON.stringify({ query, variables: { offset, limit } }),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('LeetCode submissionList error: HTTP ' + response.status);
  }

  const result = (await response.json()) as GraphQLResponse<{
    submissionList: {
      hasNext: boolean | null;
      submissions: LeetCodeSubmissionRecord[] | null;
    } | null;
  }>;

  if (result.errors && result.errors.length > 0) {
    throw new Error('LeetCode submissionList error: ' + result.errors[0].message);
  }

  const list = result.data?.submissionList;
  if (!list || list.submissions === null) {
    throw new Error(
      'LeetCode rejected the session. Copy LEETCODE_SESSION again from a signed-in leetcode.com tab.'
    );
  }

  return {
    submissions: list.submissions,
    hasNext: Boolean(list.hasNext),
  };
}

export interface SubmissionScan {
  /** Newest first, including non-accepted and non-programming submissions. */
  submissions: LeetCodeSubmissionRecord[];
  newestId: string | null;
  /** True when the known marker was found, so the scan is complete. */
  reachedMarker: boolean;
  /** True when the page budget ran out before the marker or the end. */
  truncated: boolean;
}

/**
 * Page the signed-in user's submission history until a known submission id is
 * reached. Unlike the public `recentAcSubmissionList` (capped at 20), this can
 * see every recent submission, so a busy day cannot silently drop problems.
 */
export async function fetchSubmissionScan(
  session: string | null | undefined,
  stopId: string | null,
  maxSubmissions = 200
): Promise<SubmissionScan> {
  if (!session) {
    return { submissions: [], newestId: null, reachedMarker: false, truncated: false };
  }

  const pageSize = 20;
  const submissions: LeetCodeSubmissionRecord[] = [];
  let newestId: string | null = null;
  let reachedMarker = false;

  for (let offset = 0; offset < maxSubmissions; offset += pageSize) {
    const page = await fetchSubmissionPage(session, offset, pageSize);

    if (page.submissions.length === 0) break;
    if (!newestId) newestId = page.submissions[0]?.id ?? null;

    for (const submission of page.submissions) {
      if (stopId && submission.id === stopId) {
        reachedMarker = true;
        break;
      }
      submissions.push(submission);
    }

    if (reachedMarker) break;
    if (!page.hasNext) return { submissions, newestId, reachedMarker, truncated: false };
  }

  const exhausted = submissions.length < maxSubmissions;
  return {
    submissions,
    newestId,
    reachedMarker,
    truncated: Boolean(stopId) && !reachedMarker && !exhausted,
  };
}

export interface SolvedProblem {
  questionId: string;
  title: string;
  titleSlug: string;
  difficulty: string;
}
/**
 * The complete set of problems the signed-in user has solved. LeetCode exposes
 * this through the authenticated problem list (`status: "AC"`), which is much
 * more complete than the public recent-submission feed.
 */
export async function fetchSolvedProblems(
  session: string | null | undefined
): Promise<SolvedProblem[]> {
  if (!session) {
    throw new Error('A LeetCode session is required to list solved problems.');
  }

  const query = `
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
      problemsetQuestionList: questionList(
        categorySlug: $categorySlug
        limit: $limit
        skip: $skip
        filters: $filters
      ) {
        total: totalNum
        questions: data {
          questionId
          title
          titleSlug
          difficulty
        }
      }
    }
  `;

  const csrf = process.env.LEETCODE_CSRF_TOKEN;
  const pageSize = 100;
  const all: SolvedProblem[] = [];

  for (let skip = 0; skip < 5000; skip += pageSize) {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        ...REQUEST_HEADERS,
        Cookie: ['LEETCODE_SESSION=' + session, csrf ? 'csrftoken=' + csrf : null]
          .filter(Boolean)
          .join('; '),
      },
      body: JSON.stringify({
        query,
        variables: { categorySlug: '', limit: pageSize, skip, filters: { status: 'AC' } },
      }),
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('LeetCode solved list error: HTTP ' + response.status);
    }

    const result = (await response.json()) as GraphQLResponse<{
      problemsetQuestionList: {
        total: number;
        questions: SolvedProblem[] | null;
      } | null;
    }>;

    if (result.errors && result.errors.length > 0) {
      throw new Error('LeetCode solved list error: ' + result.errors[0].message);
    }

    const list = result.data?.problemsetQuestionList;
    if (!list) {
      throw new Error(
        'LeetCode rejected the session. Copy LEETCODE_SESSION again from a signed-in leetcode.com tab.'
      );
    }

    const questions = list.questions ?? [];
    all.push(...questions);

    if (questions.length === 0 || all.length >= list.total) break;
  }

  if (all.length === 0) {
    throw new Error(
      'LeetCode returned no solved problems. Check that the session belongs to the right account and has not expired.'
    );
  }

  return all;
}

/**
 * Which LeetCode account does this session belong to? Returns null when the
 * cookie is missing or expired. Used to prevent importing another account's
 * submissions into the user's cards.
 */
export async function fetchSessionUsername(
  session: string | null | undefined
): Promise<string | null> {
  if (!session) return null;

  const csrf = process.env.LEETCODE_CSRF_TOKEN;
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      ...REQUEST_HEADERS,
      Cookie: ['LEETCODE_SESSION=' + session, csrf ? 'csrftoken=' + csrf : null]
        .filter(Boolean)
        .join('; '),
    },
    body: JSON.stringify({ query: 'query { userStatus { username isSignedIn } }' }),
    cache: 'no-store',
  });

  if (!response.ok) return null;

  const result = (await response.json()) as GraphQLResponse<{
    userStatus: { username: string | null; isSignedIn: boolean } | null;
  }>;

  if (result.errors && result.errors.length > 0) return null;

  const status = result.data?.userStatus;
  return status?.isSignedIn && status.username ? status.username : null;
}

export async function fetchProblemDetails(titleSlug: string): Promise<LeetCodeProblem> {
  const query = `
    query questionData($titleSlug: String!) {
      question(titleSlug: $titleSlug) {
        questionId
        title
        titleSlug
        difficulty
        topicTags { name }
        content
      }
    }
  `;

  const data = await leetcodeQuery<{ question: LeetCodeProblem | null }>(
    query,
    { titleSlug },
    { revalidate: 86400 }
  );

  if (!data.question) {
    throw new Error('LeetCode problem not found: ' + titleSlug);
  }

  return data.question;
}

/**
 * Submission code is not part of recentAcSubmissionList; it has to be
 * requested separately from submissionDetails.
 *
 * LeetCode only exposes the code to an authenticated session, so this returns
 * null unless a session cookie is available. Pass `session` explicitly, or set
 * the server-only `LEETCODE_SESSION` environment variable.
 */
export async function fetchSubmissionCode(
  submissionId: string,
  session: string | null | undefined = process.env.LEETCODE_SESSION
): Promise<string | null> {
  const numericId = Number.parseInt(submissionId, 10);
  if (!Number.isFinite(numericId)) return null;
  if (!session) return null;

  const csrf = process.env.LEETCODE_CSRF_TOKEN;
  const query = `
    query submissionDetails($submissionId: Int!) {
      submissionDetails(submissionId: $submissionId) {
        code
      }
    }
  `;

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      ...REQUEST_HEADERS,
      Cookie: ['LEETCODE_SESSION=' + session, csrf ? 'csrftoken=' + csrf : null]
        .filter(Boolean)
        .join('; '),
    },
    body: JSON.stringify({ query, variables: { submissionId: numericId } }),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('LeetCode submissionDetails error: HTTP ' + response.status);
  }

  const result = (await response.json()) as GraphQLResponse<{
    submissionDetails: { code: string } | null;
  }>;

  if (result.errors && result.errors.length > 0) {
    throw new Error('LeetCode submissionDetails error: ' + result.errors[0].message);
  }

  return result.data?.submissionDetails?.code ?? null;
}
