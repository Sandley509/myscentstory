'use client';

import { Banner, Button, Field, TextInput } from '@/components/admin/ui';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { useCallback, useEffect, useState } from 'react';

type Stage = 'loading' | 'off' | 'scanning' | 'codes' | 'on' | 'unavailable';

/**
 * What the authenticator app shows above the code. Your store's name, not the
 * machine you happened to set it up from.
 */
function issuerName(): string {
  const name = process.env.NEXT_PUBLIC_STORE_NAME?.trim();
  if (name) return name;
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) {
    try {
      return new URL(site).hostname;
    } catch {
      /* fall through */
    }
  }
  return typeof window === 'undefined' ? 'Store admin' : window.location.host;
}

/**
 * Supabase hands back the QR as a raw SVG sized in grid units (often 29×29)
 * and sometimes without a viewBox. Dropped into an <img> at 180px that paints
 * a tiny code in the corner — or nothing at all. So: strip the XML prologue,
 * give it a viewBox if it lacks one, and let it fill its box.
 */
function normaliseQr(svg: string): string {
  const s = svg
    .trim()
    .replace(/<\?xml[^>]*\?>/i, '')
    .replace(/<!DOCTYPE[^>]*>/i, '')
    // Belt and braces: this is inlined, and it comes from the network.
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .trim();

  const open = s.match(/<svg[^>]*>/i);
  if (!open) return s;

  let tag = open[0];
  if (!/viewBox=/i.test(tag)) {
    const w = tag.match(/\bwidth="([\d.]+)"/i);
    const h = tag.match(/\bheight="([\d.]+)"/i);
    if (w && h) tag = tag.replace(/<svg/i, `<svg viewBox="0 0 ${w[1]} ${h[1]}"`);
  }
  tag = tag
    .replace(/\bwidth="[^"]*"/i, '')
    .replace(/\bheight="[^"]*"/i, '')
    .replace(/<svg/i, '<svg width="100%" height="100%"');

  return s.replace(open[0], tag);
}

export function TwoStep() {
  const [stage, setStage] = useState<Stage>('loading');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const supabase = createBrowserSupabase();

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      setStage('unavailable');
      setError(error.message);
      return;
    }
    const verified = (data?.totp ?? []).find((f) => f.status === 'verified');
    if (verified) {
      setFactorId(verified.id);
      setStage('on');
    } else {
      setStage('off');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Starts enrolment: clears any half-finished attempt, then asks for a new secret. */
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      // An abandoned attempt leaves an unverified factor behind, and the name
      // has to be unique, so clear those out first.
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const f of existing?.all ?? []) {
        if (f.factor_type === 'totp' && f.status === 'unverified') {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator app',
        // Without this, Supabase labels the entry with whatever host you
        // enrolled from — "localhost:3000" when set up against the dev server.
        issuer: issuerName()
      });
      if (error) throw error;
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
      setUri(data.totp.uri);
      setCode('');
      setStage('scanning');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start setup.');
    } finally {
      setBusy(false);
    }
  };

  /** Confirms the six digits, then issues the recovery codes. */
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (error) throw error;

      // Past this line two-step IS on, whatever happens next. The backup codes
      // are a separate, experimental API that can throw as well as return an
      // error, so it gets its own guard — a failure here must never be reported
      // as a bad code, and must never leave the user on the setup screen
      // believing nothing happened.
      let codes: string[] | null = null;
      let codesProblem: string | null = null;
      try {
        const { data, error: codeError } = await supabase.auth.mfa.recoveryCodes.generate();
        if (codeError) codesProblem = codeError.message;
        else codes = data.codes ?? [];
      } catch (codeError) {
        codesProblem = codeError instanceof Error ? codeError.message : 'Backup codes are unavailable.';
      }

      setSecret(null);
      setQr(null);
      setUri(null);

      if (codes) {
        setRecovery(codes);
        setStage('codes');
        return;
      }

      // The important half worked. Say so plainly, and say what is missing.
      setRecovery(null);
      setStage('on');
      setError(
        `Two-step verification is now ON — your next login will ask for a code. Backup codes could not be created (${codesProblem}). Without them, a lost phone means recovering with: npm run disable-2fa`
      );
    } catch (err) {
      setError(
        err instanceof Error && /invalid|expired/i.test(err.message)
          ? 'That code was not right. Check the app and try the current six digits.'
          : err instanceof Error
            ? err.message
            : 'Could not confirm the code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    setBusy(true);
    setError(null);
    try {
      // Same guard as above: this API can throw outright, not just return an error.
      const { data, error } = await supabase.auth.mfa.recoveryCodes.regenerate();
      if (error) throw error;
      setRecovery(data.codes ?? []);
      setStage('codes');
      return;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create new codes.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    if (!factorId) return;
    if (!confirm2('Turn off two-step verification? Your admin will be protected by the password alone.')) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      await supabase.auth.mfa.recoveryCodes.unenroll();
      setFactorId(null);
      setRecovery(null);
      setStage('off');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not turn it off.');
    } finally {
      setBusy(false);
    }
  };

  const copyCodes = () => {
    if (recovery) navigator.clipboard?.writeText(recovery.join('\n'));
  };

  return (
    <div className="flex flex-col gap-4">
      {error && <Banner tone="critical">{error}</Banner>}

      {stage === 'loading' && <p className="text-admin-subdued">Checking…</p>}

      {stage === 'unavailable' && (
        <p className="text-admin-subdued">
          Two-step verification isn&apos;t available on this Supabase project. Turn on MFA (TOTP) in the Supabase
          dashboard under Authentication, then reload this page.
        </p>
      )}

      {stage === 'off' && (
        <>
          <p className="text-admin-subdued">
            Off. Anyone who learns your password can open this admin. With it on, logging in also needs the
            six-digit code from an app on your phone.
          </p>
          <div>
            <Button variant="primary" onClick={start} disabled={busy}>
              {busy ? 'Starting…' : 'Turn on two-step verification'}
            </Button>
          </div>
        </>
      )}

      {stage === 'scanning' && (
        <>
          <p className="text-admin-subdued">
            Open your authenticator app — Google Authenticator, Authy, or the one in your password manager — and
            scan this. Then type the six digits it shows.
          </p>
          {qr && (
            <div
              className="h-[196px] w-[196px] rounded-xl bg-white p-3"
              role="img"
              aria-label="QR code for your authenticator app"
              dangerouslySetInnerHTML={{ __html: normaliseQr(qr) }}
            />
          )}
          {secret && (
            <p className="text-[13px] text-admin-subdued">
              Can&apos;t scan? Type this key in by hand: <code className="select-all break-all">{secret}</code>
            </p>
          )}
          {uri && (
            <p className="text-[13px] text-admin-subdued">
              Setting this up on the same phone?{' '}
              <a href={uri} className="underline">
                Open it in your authenticator app
              </a>
              .
            </p>
          )}
          <form onSubmit={confirm} className="flex flex-col gap-3">
            <Field label="Six-digit code" htmlFor="totp-code">
              <TextInput
                id="totp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" variant="primary" disabled={busy || code.length < 6}>
                {busy ? 'Checking…' : 'Confirm'}
              </Button>
              <Button type="button" onClick={() => setStage('off')} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        </>
      )}

      {stage === 'codes' && (
        <>
          <Banner tone="warning">
            Save these backup codes somewhere safe, now. They are shown once. If you lose your phone, each one logs
            you in a single time — without them you would be locked out of your own store.
          </Banner>
          <ul className="grid w-fit grid-cols-2 gap-x-8 gap-y-1 rounded-xl bg-admin-hover p-4 font-mono text-[14px]">
            {(recovery ?? []).map((c) => (
              <li key={c} className="select-all">
                {c}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button onClick={copyCodes}>Copy codes</Button>
            <Button variant="primary" onClick={() => setStage('on')}>
              I&apos;ve saved them
            </Button>
          </div>
        </>
      )}

      {stage === 'on' && (
        <>
          <p className="text-admin-subdued">
            <strong className="text-admin-text">On.</strong> Logging in asks for your password, then the six-digit
            code from your authenticator app.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={regenerate} disabled={busy}>
              Replace backup codes
            </Button>
            <Button onClick={turnOff} disabled={busy} variant="critical">
              Turn off
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** window.confirm, wrapped so the component stays testable and SSR-safe. */
function confirm2(message: string) {
  return typeof window === 'undefined' ? false : window.confirm(message);
}
