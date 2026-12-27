import 'server-only';

import { createServiceClient } from '@/lib/supabase/server';
// web-push is CommonJS and exposes no ESM default export, so these must be
// named imports — a default import builds fine but is undefined at runtime.
import { sendNotification, setVapidDetails, type PushSubscription, WebPushError } from 'web-push';

/**
 * Browser push notifications for staff — a new order buzzes your phone like
 * any app alert. Free: the message goes through the browser maker's own push
 * service (Google, Apple, Mozilla), not a paid SMS provider.
 *
 * Needs VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and NEXT_PUBLIC_VAPID_PUBLIC_KEY
 * (the same public key, which the browser needs when subscribing). Generate a
 * pair once with: npx web-push generate-vapid-keys
 */
const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY ?? '';

export const pushConfigured = () => Boolean(PUBLIC_KEY && PRIVATE_KEY);

let ready = false;
function configure() {
  if (ready) return;
  // mailto: so a push service can reach you if your messages start failing.
  const contact = process.env.EMAIL_FROM?.match(/<(.+)>/)?.[1] ?? process.env.EMAIL_FROM ?? 'support@myscentstory.net';
  setVapidDetails(`mailto:${contact.trim()}`, PUBLIC_KEY, PRIVATE_KEY);
  ready = true;
}

export type PushPayload = {
  title: string;
  body: string;
  /** Opened when the notification is tapped. */
  url?: string;
  /** Replaces an earlier notification with the same tag instead of stacking. */
  tag?: string;
};

type Row = { id: string; endpoint: string; p256dh: string; auth: string };

/**
 * Sends one notification to every device that has alerts switched on, or only
 * to `userId`'s devices. Devices the push service reports as gone are deleted,
 * so an uninstalled phone stops being retried forever.
 */
export async function sendPush(payload: PushPayload, { userId }: { userId?: string } = {}) {
  if (!pushConfigured()) return { sent: 0, failed: 0, reason: 'not-configured' as const };
  configure();

  const db = createServiceClient();
  let query = db.from('push_subscriptions').select('id, endpoint, p256dh, auth');
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) {
    // Before migration 0006 the table doesn't exist; alerts simply stay off.
    if (!/push_subscriptions/.test(error.message)) console.error('[push]', error.message);
    return { sent: 0, failed: 0, reason: 'no-table' as const };
  }

  const subs = (data ?? []) as Row[];
  const body = JSON.stringify(payload);
  const dead: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.all(
    subs.map(async (s) => {
      const subscription: PushSubscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
      try {
        await sendNotification(subscription, body, { TTL: 60 * 60 * 12, urgency: 'high' });
        sent += 1;
      } catch (e) {
        failed += 1;
        // 404/410 mean the browser threw the subscription away for good.
        if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) dead.push(s.id);
        else console.error('[push]', e instanceof Error ? e.message : e);
      }
    })
  );

  if (dead.length) await db.from('push_subscriptions').delete().in('id', dead);
  if (sent) {
    await db
      .from('push_subscriptions')
      .update({ last_used_at: new Date().toISOString() })
      .in('id', subs.filter((s) => !dead.includes(s.id)).map((s) => s.id));
  }
  return { sent, failed, reason: null };
}

const money = (n: number, currency: string) => {
  try {
    return new Intl.NumberFormat('en-CA', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
};

/**
 * Announces a paid order to every staff device, once. Called from the Stripe
 * webhook and from the thank-you page's recovery path, so a missed webhook
 * doesn't cost you the alert either.
 */
export async function notifyStaffOfOrder(orderId: string): Promise<void> {
  if (!pushConfigured()) return;
  const db = createServiceClient();

  const { data: order } = await db
    .from('orders')
    .select('id, order_number, total, currency, financial_status, staff_notified_at')
    .eq('id', orderId)
    .maybeSingle();
  if (!order || order.financial_status !== 'paid' || order.staff_notified_at) return;

  // Claim it first, so two webhook deliveries can't both buzz your phone.
  const { data: claimed } = await db
    .from('orders')
    .update({ staff_notified_at: new Date().toISOString() })
    .eq('id', orderId)
    .is('staff_notified_at', null)
    .select('id');
  if (!claimed?.length) return;

  const { count } = await db.from('order_line_items').select('id', { count: 'exact', head: true }).eq('order_id', orderId);
  const items = count ?? 0;

  const res = await sendPush({
    title: `New order #${order.order_number}`,
    body: `${money(Number(order.total), order.currency ?? 'CAD')} · ${items} item${items === 1 ? '' : 's'}`,
    url: `/admin/orders/${orderId}`,
    tag: `order-${order.order_number}`
  });
  // Nothing sent (no devices yet, or all failed): let it be announced again later.
  if (!res.sent) await db.from('orders').update({ staff_notified_at: null }).eq('id', orderId);
}
