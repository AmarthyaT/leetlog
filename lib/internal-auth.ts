import { timingSafeEqual } from 'crypto';

/**
 * Cron jobs and the internal card-generation webhook share one secret.
 * If CRON_SECRET is missing we fail closed instead of accepting
 * the literal string "Bearer undefined".
 */
export function isAuthorizedInternalRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get('authorization');
  if (!header) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const provided = Buffer.from(header);

  // timingSafeEqual requires equal-length buffers, so compare lengths first.
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}
