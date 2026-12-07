import { cookies } from 'next/headers';
import { fetchSessionUsername } from '@/lib/leetcode';

/**
 * The LeetCode session needed to read submission code. It is stored in an
 * httpOnly cookie (set from Settings) or provided by the server environment.
 * The value is never sent to the browser's JavaScript.
 *
 * The per-user cookie wins over the environment variable. A server-wide
 * `LEETCODE_SESSION` is only meant for single-user/local setups: if it took
 * precedence, every signed-in user would silently act as the account that
 * owns the env cookie.
 */
export const LEETCODE_SESSION_COOKIE = 'leetlog_lc_session';

export function getLeetCodeSession(): string | null {
  const fromCookie = cookies().get(LEETCODE_SESSION_COOKIE)?.value;
  if (fromCookie) return fromCookie;

  return process.env.LEETCODE_SESSION ?? null;
}

export function getLeetCodeSessionSource(): 'env' | 'browser' | null {
  if (cookies().get(LEETCODE_SESSION_COOKIE)?.value) return 'browser';
  if (process.env.LEETCODE_SESSION) return 'env';
  return null;
}

interface CachedOwner {
  username: string | null;
  checkedAt: number;
}

const OWNER_CACHE_TTL_MS = 5 * 60 * 1000;
const ownerCache = new Map<string, CachedOwner>();

/**
 * Verify that a LeetCode session belongs to the account linked to this LeetLog
 * profile. Without this, a session (including a shared env session) could be
 * used to read another person's solved list or import their submissions.
 */
export async function verifySessionOwner(
  session: string,
  expectedUsername: string | null
): Promise<{ ok: true } | { ok: false; actual: string | null }> {
  if (!expectedUsername) return { ok: false, actual: null };

  const now = Date.now();
  const cached = ownerCache.get(session);

  let actual: string | null;
  if (cached && now - cached.checkedAt < OWNER_CACHE_TTL_MS) {
    actual = cached.username;
  } else {
    try {
      actual = await fetchSessionUsername(session);
    } catch {
      // Treat a network/LeetCode failure as "cannot verify" rather than
      // throwing a 500 out of the route.
      actual = null;
    }
    ownerCache.set(session, { username: actual, checkedAt: now });
    if (ownerCache.size > 100) {
      const oldest = ownerCache.keys().next().value;
      if (oldest) ownerCache.delete(oldest);
    }
  }

  if (!actual) return { ok: false, actual: null };
  return actual.toLowerCase() === expectedUsername.toLowerCase()
    ? { ok: true }
    : { ok: false, actual };
}
