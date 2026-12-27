'use client';

import { Button, Field, TextInput } from '@/components/admin/ui';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';

type Step = 'password' | 'code';

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<Step>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const next = params.get('next');
  const safeNext = next && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';

  /** True when the account has two-step on and this session hasn't cleared it yet. */
  const needsCode = useCallback(async () => {
    const supabase = createBrowserSupabase();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return data?.nextLevel === 'aal2' && data?.currentLevel !== 'aal2';
  }, []);

  // Arriving at ?verify=1 means a page bounced us here: the password is already
  // accepted and only the code is outstanding, so skip straight to it.
  useEffect(() => {
    if (params.get('verify') !== '1') return;
    needsCode().then((need) => {
      if (need) setStep('code');
    });
  }, [params, needsCode]);

  const onPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createBrowserSupabase();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message === 'Invalid login credentials' ? 'Incorrect email or password.' : error.message);
      setLoading(false);
      return;
    }

    if (await needsCode()) {
      setPassword('');
      setCode('');
      setStep('code');
      setLoading(false);
      return;
    }

    router.replace(safeNext);
    router.refresh();
  };

  const onCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createBrowserSupabase();
    const entered = code.trim();

    try {
      if (useRecovery) {
        const { error } = await supabase.auth.mfa.recoveryCodes.verify({ code: entered });
        if (error) throw error;
      } else {
        const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
        if (listError) throw listError;
        const factor = (factors?.totp ?? []).find((f) => f.status === 'verified');
        if (!factor) throw new Error('No authenticator app is set up on this account.');
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: entered });
        if (error) throw error;
      }
      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && /invalid|expired|not found/i.test(err.message)
          ? useRecovery
            ? 'That backup code was not recognised, or it has already been used.'
            : 'That code was not right. It changes every 30 seconds — try the current one.'
          : err instanceof Error
            ? err.message
            : 'Could not verify that code.'
      );
      setLoading(false);
    }
  };

  const startOver = async () => {
    await createBrowserSupabase().auth.signOut();
    setStep('password');
    setCode('');
    setError(null);
    setUseRecovery(false);
  };

  const header = (title: string, sub: string) => (
    <div className="mb-2 flex flex-col items-center text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-admin-top text-[18px] font-bold text-white">
        {(process.env.NEXT_PUBLIC_STORE_NAME || 'S').trim().charAt(0).toUpperCase()}
      </span>
      <h1 className="text-[20px] font-bold">{title}</h1>
      <p className="text-admin-subdued">{sub}</p>
    </div>
  );

  if (step === 'code') {
    return (
      <form onSubmit={onCode} className="flex flex-col gap-4">
        {header(
          useRecovery ? 'Enter a backup code' : 'Two-step verification',
          useRecovery ? 'One of the codes you saved when you set this up' : 'Open your authenticator app for the six digits'
        )}
        <Field label={useRecovery ? 'Backup code' : 'Six-digit code'} htmlFor="code">
          <TextInput
            id="code"
            inputMode={useRecovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            autoFocus
            required
            placeholder={useRecovery ? 'xxxx-xxxx' : '123456'}
            value={code}
            onChange={(e) => setCode(useRecovery ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </Field>
        {error && (
          <p className="text-[13px] text-admin-critical" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={loading || code.length < 6} className="h-10 w-full">
          {loading ? 'Checking…' : 'Verify'}
        </Button>
        <div className="flex justify-between text-[13px]">
          <button
            type="button"
            className="text-admin-subdued underline"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode('');
              setError(null);
            }}
          >
            {useRecovery ? 'Use the app instead' : 'Lost your phone?'}
          </button>
          <button type="button" className="text-admin-subdued underline" onClick={startOver}>
            Start over
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onPassword} className="flex flex-col gap-4">
      {header('Log in', 'Continue to your store admin')}
      <Field label="Email" htmlFor="email">
        <TextInput id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="password">
        <TextInput
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      {error && (
        <p className="text-[13px] text-admin-critical" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={loading} className="h-10 w-full">
        {loading ? 'Logging in…' : 'Log in'}
      </Button>
    </form>
  );
}

export function LoginForm() {
  return (
    <Suspense>
      <Form />
    </Suspense>
  );
}
