'use client';

import { Banner, Button } from '@/components/admin/ui';
import { countPushDevices, removePushDevice, savePushDevice, sendTestPush } from '@/lib/admin/actions/push';
import { useEffect, useState } from 'react';

/** base64url (what VAPID keys are) → the bytes the browser wants. */
function toBytes(base64url: string): ArrayBuffer {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

const b64 = (buf: ArrayBuffer | null) =>
  buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';

/** "iPhone · Safari", so you can tell your devices apart in the list. */
function describeDevice(): string {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : 'Computer';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  return `${device} · ${browser}`;
}

type State = 'loading' | 'unsupported' | 'needs-install' | 'off' | 'on' | 'blocked';

/**
 * Switches new-order alerts on for the device you're holding. Each device is
 * separate: turning it on for your phone doesn't affect your laptop.
 */
export function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [devices, setDevices] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      if (!supported) {
        // iOS only exposes push once the site is on the Home Screen.
        const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
        setState(iOS ? 'needs-install' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') return setState('blocked');
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = await reg?.pushManager.getSubscription();
        setState(sub ? 'on' : 'off');
      } catch {
        setState('off');
      }
      const res = await countPushDevices();
      if (res.ok) setDevices(res.data.devices);
    })();
  }, []);

  const enable = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'blocked' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) }));

      const res = await savePushDevice({
        endpoint: sub.endpoint,
        p256dh: b64(sub.getKey('p256dh')),
        auth: b64(sub.getKey('auth')),
        label: describeDevice()
      });
      if (!res.ok) {
        await sub.unsubscribe().catch(() => undefined);
        setError(res.error);
        return;
      }
      setState('on');
      setDevices((n) => (n ?? 0) + 1);
      setMessage('Alerts are on for this device.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t turn alerts on.');
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushDevice(sub.endpoint);
        await sub.unsubscribe().catch(() => undefined);
      }
      setState('off');
      setDevices((n) => Math.max(0, (n ?? 1) - 1));
      setMessage('Alerts are off for this device.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t turn alerts off.');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await sendTestPush();
    if (res.ok) setMessage(`Sent to ${res.data.sent} device${res.data.sent === 1 ? '' : 's'} — check your phone.`);
    else setError(res.error);
    setBusy(false);
  };

  if (!publicKey) {
    return (
      <Banner tone="warning" title="Not set up yet">
        Add <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> to your environment variables, then
        redeploy.
      </Banner>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-admin-subdued">
        Get a notification on this device the moment a customer pays. Each device is separate, so turn it on wherever you want the
        alerts.
      </p>

      {state === 'needs-install' && (
        <Banner tone="info" title="Add the admin to your Home Screen first">
          On iPhone and iPad, alerts only work once the site is installed. In Safari, tap <strong>Share</strong> →{' '}
          <strong>Add to Home Screen</strong>, open it from there, then come back to this page.
        </Banner>
      )}
      {state === 'unsupported' && <Banner tone="warning">This browser can’t show notifications. Try Chrome, Edge or Safari.</Banner>}
      {state === 'blocked' && (
        <Banner tone="critical" title="Notifications are blocked">
          Your browser is blocking them for this site. Allow notifications in the site settings (the icon beside the address), then
          reload.
        </Banner>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {state === 'on' ? (
          <>
            <Button disabled={busy} onClick={disable}>
              Turn off on this device
            </Button>
            <Button variant="secondary" disabled={busy} onClick={test}>
              Send a test
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            disabled={busy || state === 'loading' || state === 'unsupported' || state === 'needs-install' || state === 'blocked'}
            onClick={enable}
          >
            {busy ? 'Working…' : 'Turn on for this device'}
          </Button>
        )}
        {devices !== null && devices > 0 && (
          <span className="text-admin-subdued">
            {devices} device{devices === 1 ? '' : 's'} getting alerts
          </span>
        )}
      </div>

      {message && <Banner tone="success">{message}</Banner>}
      {error && <Banner tone="critical">{error}</Banner>}
    </div>
  );
}
