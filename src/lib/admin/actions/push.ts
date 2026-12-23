'use server';

import { action, requireStaff } from '@/lib/admin/auth';
import { pushConfigured, sendPush } from '@/lib/push';
import { createServiceClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export type DeviceInput = { endpoint: string; p256dh: string; auth: string; label?: string };

/** Turns order alerts on for the device the staff member is using right now. */
export async function savePushDevice(input: DeviceInput) {
  return action(async () => {
    const { user } = await requireStaff();
    if (!pushConfigured()) throw new Error('Push notifications aren’t set up on this deployment yet (VAPID keys missing).');
    if (!/^https:\/\//.test(input.endpoint)) throw new Error('That device didn’t return a valid subscription.');

    const { error } = await createServiceClient()
      .from('push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          endpoint: input.endpoint,
          p256dh: input.p256dh,
          auth: input.auth,
          label: input.label?.slice(0, 60) || null
        },
        { onConflict: 'endpoint' }
      );
    if (error) {
      throw new Error(
        /push_subscriptions/.test(error.message)
          ? 'Run supabase/migrations/0006_order_push_alerts.sql in Supabase first.'
          : error.message
      );
    }
    revalidatePath('/admin/settings');
  });
}

/** Turns alerts off for this device. */
export async function removePushDevice(endpoint: string) {
  return action(async () => {
    const { user } = await requireStaff();
    const { error } = await createServiceClient()
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id)
      .eq('endpoint', endpoint);
    if (error) throw new Error(error.message);
    revalidatePath('/admin/settings');
  });
}

/** Sends a test alert to this staff member's own devices. */
export async function sendTestPush() {
  return action(async () => {
    const { user } = await requireStaff();
    const res = await sendPush(
      {
        title: 'Alerts are working',
        body: 'This is what a new order will look like.',
        url: '/admin/orders',
        tag: 'mss-test'
      },
      { userId: user.id }
    );
    if (!res.sent) {
      throw new Error(
        res.reason === 'not-configured'
          ? 'Push notifications aren’t set up on this deployment yet (VAPID keys missing).'
          : 'No device received it. Turn alerts on for this device first.'
      );
    }
    return { sent: res.sent };
  });
}

/** How many devices this staff member has alerts on for. */
export async function countPushDevices() {
  return action(async () => {
    const { user } = await requireStaff();
    const { count, error } = await createServiceClient()
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);
    if (error) return { devices: 0, ready: false };
    return { devices: count ?? 0, ready: true };
  });
}
