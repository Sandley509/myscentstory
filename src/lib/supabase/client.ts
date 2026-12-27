'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './env';

let client: SupabaseClient | null = null;

/** Browser client (admin only) — used for login and direct media uploads. */
export function createBrowserSupabase(): SupabaseClient {
  if (!client) {
    client = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        experimental: {
          // Backup codes for two-step verification (auth.mfa.recoveryCodes.*).
          // Supabase ships this behind a flag and throws without it. Marked
          // experimental upstream, so it may change in a future @supabase/ssr
          // release; if it ever stops working, two-step itself is unaffected
          // and `npm run disable-2fa` remains the way back in.
          recoveryCodes: true
        }
      }
    });
  }
  return client;
}
