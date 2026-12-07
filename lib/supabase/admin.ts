import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Server-only Supabase client using the service role key.
 * Use this for cron jobs and internal webhooks where there is no user session.
 * It bypasses RLS, so never expose it to the browser.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Missing Supabase admin credentials. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      // Next.js patches global fetch and would otherwise serve cached
      // PostgREST responses (e.g. a stale profiles.last_submission_id),
      // which makes the cron re-process the same submissions forever.
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });
}
