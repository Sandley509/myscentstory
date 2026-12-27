import 'server-only';

import { createSessionClient } from '@/lib/supabase/server';
import { supabaseConfigured } from '@/lib/supabase/env';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { cache } from 'react';

export type StaffMember = {
  user_id: string;
  email: string;
  name: string | null;
  role: 'owner' | 'staff';
};

/**
 * Where this session stands on two-step verification.
 *   enrolled  – the account has a confirmed authenticator app
 *   satisfied – the code has been entered for THIS session (or none is needed)
 */
export type MfaState = { enrolled: boolean; satisfied: boolean };

export type StaffContext = {
  supabase: SupabaseClient;
  user: User;
  staff: StaffMember;
  mfa: MfaState;
};

/** Current session + staff row (null when logged out or not staff). Cached per request. */
export const getStaffContext = cache(
  async (): Promise<{ supabase: SupabaseClient; user: User | null; staff: StaffMember | null; mfa: MfaState }> => {
    if (!supabaseConfigured) redirect('/admin/login');
    const supabase = await createSessionClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    const open: MfaState = { enrolled: false, satisfied: true };
    if (!user) return { supabase, user: null, staff: null, mfa: open };

    const { data: staff } = await supabase
      .from('staff')
      .select('user_id, email, name, role')
      .eq('user_id', user.id)
      .maybeSingle();

    // getUser() above has already validated the token with Supabase, so the
    // assurance level read from it can be trusted.
    // nextLevel 'aal2' means a confirmed factor exists; currentLevel says
    // whether this session has got past it.
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const enrolled = aal?.nextLevel === 'aal2';
    const mfa: MfaState = { enrolled, satisfied: !enrolled || aal?.currentLevel === 'aal2' };

    return { supabase, user, staff: (staff as StaffMember) ?? null, mfa };
  }
);

/** For pages: redirect to login when not signed in as staff, or when the code is still owed. */
export async function requireStaffPage(): Promise<StaffContext> {
  const ctx = await getStaffContext();
  if (!ctx.user || !ctx.staff) redirect('/admin/login');
  if (!ctx.mfa.satisfied) redirect('/admin/login?verify=1');
  return ctx as StaffContext;
}

/** For server actions: throws instead of redirecting. RLS enforces staff too. */
export async function requireStaff(): Promise<StaffContext> {
  const ctx = await getStaffContext();
  if (!ctx.user || !ctx.staff) throw new Error('Not authorised.');
  if (!ctx.mfa.satisfied) throw new Error('Two-step verification needed — log in again.');
  return ctx as StaffContext;
}

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string };

/** Wraps a server action body so errors come back as `{ ok: false, error }`. */
export async function action<T = undefined>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data } as ActionResult<T>;
  } catch (e) {
    // Let Next.js redirects/not-found propagate.
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_')) {
      throw e;
    }
    console.error('[admin action]', e);
    return { ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' };
  }
}
