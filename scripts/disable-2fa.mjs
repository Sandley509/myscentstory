#!/usr/bin/env node
/**
 * Emergency switch-off for two-step verification.
 *
 *   npm run disable-2fa -- --email you@example.com
 *
 * Use this only if you have lost BOTH the authenticator app and the backup
 * codes. It removes every two-step factor from the account, so the next login
 * needs the password alone — then turn two-step back on from /admin → Your
 * account as soon as you are in.
 *
 * It runs with the service-role key, which is why it works from your computer
 * and not from the web: whoever can run this can get past two-step, so keep
 * .env.local off shared machines.
 */
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

for (const file of ['.env.local', '.env']) {
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};

const args = process.argv.slice(2);
let email = null;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--email') email = args[++i];
  else fail(`Unknown option "${args[i]}". Use: npm run disable-2fa -- --email you@example.com`);
}
if (!email) fail('Which account? Use: npm run disable-2fa -- --email you@example.com');

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
if (!url || !serviceKey) fail('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.');

const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

// Find the user. listUsers is paged, so walk until the address turns up.
let user = null;
for (let page = 1; page <= 20 && !user; page += 1) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
  if (error) fail(`Could not read the users: ${error.message}`);
  if (!data.users.length) break;
  user = data.users.find((u) => (u.email ?? '').toLowerCase() === email.toLowerCase()) ?? null;
}
if (!user) fail(`No account with the email ${email}.`);

const { data: factorData, error: factorError } = await db.auth.admin.mfa.listFactors({ userId: user.id });
if (factorError) fail(`Could not read the two-step settings: ${factorError.message}`);

const factors = factorData?.factors ?? [];
if (!factors.length) {
  console.log(`\nTwo-step verification is already off for ${email}. Nothing to do.\n`);
  process.exit(0);
}

for (const factor of factors) {
  const { error } = await db.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor.id });
  if (error) fail(`Could not remove "${factor.friendly_name ?? factor.factor_type}": ${error.message}`);
  console.log(`  removed ${factor.factor_type}${factor.friendly_name ? ` (${factor.friendly_name})` : ''}`);
}

console.log(`\nTwo-step verification is off for ${email}. Log in with just your password,`);
console.log('then turn it back on at /admin → Your account.\n');
