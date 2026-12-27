#!/usr/bin/env node
/**
 * Adds demo orders to the store, so the dashboard, orders list, customer page
 * and analytics have something in them to look at.
 *
 *   npm run seed-order                      two CA$415 orders: one today, one two days ago
 *   npm run seed-order -- --total 250       one CA$250 order, today
 *   npm run seed-order -- --total 250 --days-ago 5
 *   npm run seed-order -- --list            show the demo orders that exist
 *   npm run seed-order -- --remove          delete every demo order and the demo customer
 *
 * Every order it creates is tagged "demo", so --remove can find them again and
 * you can tell them apart from real ones at a glance.
 *
 * Deliberately safe:
 *   - the customer's email is on example.com, a reserved domain that can never
 *     receive mail, so fulfilling a demo order cannot email a real person;
 *   - the order is marked as already emailed and already alerted, so no
 *     confirmation email and no phone notification goes out for it;
 *   - stock is NOT decremented, so demo orders don't eat real inventory.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
 */
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// --- .env.local (read by hand so this works on any Node version) -------------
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

// --- The made-up customer ----------------------------------------------------
// example.com is reserved by the IANA for documentation: mail to it goes nowhere.
export const DEMO_CUSTOMER = {
  email: 'camille.beauchamp@example.com',
  first_name: 'Camille',
  last_name: 'Beauchamp',
  // 555-01xx is the range reserved for fiction, so this can't ring a real phone.
  phone: '+1 514-555-0184',
  address: {
    name: 'Camille Beauchamp',
    line1: '1842 Rue Saint-Denis',
    line2: 'Apt 3',
    city: 'Montréal',
    state: 'QC',
    postal_code: 'H2X 3K8',
    country: 'CA',
    phone: '+1 514-555-0184'
  }
};

export const DEMO_TAG = 'demo';

/**
 * Picks real products to fill an order worth exactly `target`.
 *
 * Product prices are never altered: lines carry the catalogue price, and
 * whatever the chosen products overshoot by is recorded as a manual discount,
 * the way a staff-applied discount would be. So
 * subtotal - discount_total === total, exactly.
 *
 * @param {{id: string, title: string, variant_id: string, variant_title: string|null,
 *          sku: string|null, image_url: string|null, price: number}[]} products
 * @param {number} target  order total, in dollars
 * @param {number} offset  rotates the catalogue so repeat orders aren't identical
 */
export function buildLines(products, target, offset = 0) {
  if (!products.length) return null;

  // Rotate, then work down from the dearest item that still fits the budget.
  const rotated = products.map((_, i) => products[(i + offset) % products.length]);
  const affordable = [...rotated].sort((a, b) => b.price - a.price);

  const lines = [];
  let subtotal = 0;
  const MAX_LINES = 4;

  while (subtotal < target && lines.length < MAX_LINES) {
    const remaining = target - subtotal;
    const pick = affordable.find((p) => p.price <= remaining) ?? null;
    if (!pick) break;

    const existing = lines.find((l) => l.variant_id === pick.variant_id);
    if (existing) existing.quantity += 1;
    else lines.push({ ...pick, quantity: 1 });
    subtotal = round(subtotal + pick.price);
  }

  // Nothing was cheap enough to fit, or the catalogue is tiny: take the cheapest
  // single item and let the discount absorb the overshoot.
  if (!lines.length) {
    const cheapest = affordable[affordable.length - 1];
    lines.push({ ...cheapest, quantity: 1 });
    subtotal = cheapest.price;
  }

  // Still short of the target (every item too dear to add another): add one more
  // of the cheapest until we reach or pass it.
  const cheapest = affordable[affordable.length - 1];
  while (subtotal < target) {
    const existing = lines.find((l) => l.variant_id === cheapest.variant_id);
    if (existing) existing.quantity += 1;
    else lines.push({ ...cheapest, quantity: 1 });
    subtotal = round(subtotal + cheapest.price);
  }

  const discount = round(subtotal - target);
  return { lines, subtotal, discount, total: target };
}

const round = (n) => Math.round(n * 100) / 100;
const money = (n) => `CA$${n.toFixed(2)}`;

// --- Arguments ---------------------------------------------------------------
function parseArgs(argv) {
  const out = { total: null, daysAgo: null, remove: false, list: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--remove') out.remove = true;
    else if (a === '--list') out.list = true;
    else if (a === '--total') out.total = Number(argv[++i]);
    else if (a === '--days-ago') out.daysAgo = Number(argv[++i]);
    else fail(`Unknown option "${a}". Try: npm run seed-order -- --total 250 --days-ago 3`);
  }
  if (out.total !== null && !(out.total > 0)) fail('--total must be a number of dollars, e.g. --total 415');
  if (out.daysAgo !== null && !(out.daysAgo >= 0)) fail('--days-ago must be 0 or more, e.g. --days-ago 2');
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) {
    fail('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Fill them in .env.local first.');
  }
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  if (args.list) return list(db);
  if (args.remove) return remove(db);

  // Default: exactly what a fresh store needs to look alive — two orders.
  const wanted =
    args.total === null && args.daysAgo === null
      ? [
          { total: 415, daysAgo: 0 },
          { total: 415, daysAgo: 2 }
        ]
      : [{ total: args.total ?? 415, daysAgo: args.daysAgo ?? 0 }];

  // --- the catalogue ---------------------------------------------------------
  const { data: products, error: productError } = await db
    .from('products')
    .select('id, title, status, product_variants (id, title, sku, price, position)')
    .eq('status', 'active')
    .limit(60);
  if (productError) fail(`Could not read products: ${productError.message}`);

  const catalogue = (products ?? [])
    .map((p) => {
      const variants = [...(p.product_variants ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      const v = variants[0];
      if (!v || !(Number(v.price) > 0)) return null;
      return {
        id: p.id,
        title: p.title,
        variant_id: v.id,
        variant_title: variants.length > 1 ? v.title : null,
        sku: v.sku ?? null,
        image_url: null,
        price: Number(v.price)
      };
    })
    .filter(Boolean);

  if (!catalogue.length) {
    fail('No active products with a price, so there is nothing to put in an order. Import your products first.');
  }

  // Product photos, so the order lines look like the real thing in the admin.
  const { data: images } = await db
    .from('product_images')
    .select('product_id, url, position')
    .in('product_id', catalogue.map((c) => c.id));
  for (const line of catalogue) {
    const mine = (images ?? [])
      .filter((i) => i.product_id === line.id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    line.image_url = mine[0]?.url ?? null;
  }

  // --- the customer ----------------------------------------------------------
  const { data: customer, error: customerError } = await db
    .from('customers')
    .upsert(
      {
        email: DEMO_CUSTOMER.email,
        first_name: DEMO_CUSTOMER.first_name,
        last_name: DEMO_CUSTOMER.last_name,
        phone: DEMO_CUSTOMER.phone,
        accepts_marketing: true,
        note: 'Made-up customer for demo orders. Created by npm run seed-order.',
        tags: [DEMO_TAG],
        default_address: DEMO_CUSTOMER.address
      },
      { onConflict: 'email' }
    )
    .select('id')
    .single();
  if (customerError) fail(`Could not create the demo customer: ${customerError.message}`);

  console.log(`\nCustomer: ${DEMO_CUSTOMER.first_name} ${DEMO_CUSTOMER.last_name} <${DEMO_CUSTOMER.email}>`);

  for (const [index, spec] of wanted.entries()) {
    await createOrder(db, { ...spec, customerId: customer.id, catalogue, offset: index });
  }

  console.log(`\nDone. They are in /admin → Orders, tagged "${DEMO_TAG}".`);
  console.log(`Remove them any time with:  npm run seed-order -- --remove\n`);
}

async function createOrder(db, { total, daysAgo, customerId, catalogue, offset }) {
  const cheapest = Math.min(...catalogue.map((c) => c.price));
  if (total < cheapest) {
    fail(
      `An order can't total ${money(total)}: the cheapest product in the store is ${money(cheapest)}. ` +
        `Use --total ${Math.ceil(cheapest)} or more.`
    );
  }

  const built = buildLines(catalogue, total, offset);
  if (!built) fail('Could not build the order lines.');

  const placedAt = new Date(Date.now() - daysAgo * 86_400_000);
  // Mid-afternoon reads more plausibly than "exactly now, two days ago".
  if (daysAgo > 0) placedAt.setHours(14, 37, 0, 0);
  const at = placedAt.toISOString();

  const { data: order, error } = await db
    .from('orders')
    .insert({
      customer_id: customerId,
      email: DEMO_CUSTOMER.email,
      phone: DEMO_CUSTOMER.phone,
      financial_status: 'paid',
      fulfillment_status: 'unfulfilled',
      status: 'open',
      currency: 'CAD',
      subtotal: built.subtotal,
      discount_total: built.discount,
      shipping_total: 0,
      tax_total: 0,
      total: built.total,
      shipping_address: DEMO_CUSTOMER.address,
      billing_address: DEMO_CUSTOMER.address,
      note: 'Demo order created by npm run seed-order. Safe to delete.',
      tags: [DEMO_TAG],
      shipment_status: 'confirmed',
      // Both stamped so this order can never trigger a customer email or a
      // phone alert, however it is touched later.
      confirmation_email_sent_at: at,
      staff_notified_at: at,
      created_at: at,
      updated_at: at
    })
    .select('id, order_number')
    .single();
  if (error) fail(`Could not create the order: ${error.message}`);

  const { error: lineError } = await db.from('order_line_items').insert(
    built.lines.map((l) => ({
      order_id: order.id,
      product_id: l.id,
      variant_id: l.variant_id,
      title: l.title,
      variant_title: l.variant_title,
      sku: l.sku,
      image_url: l.image_url,
      quantity: l.quantity,
      price: l.price
    }))
  );
  if (lineError) fail(`Could not add the order lines: ${lineError.message}`);

  await db.from('order_events').insert([
    { order_id: order.id, message: `Order #${order.order_number} was placed through the online store.`, created_at: at },
    { order_id: order.id, message: `A CAD ${built.total.toFixed(2)} payment was processed via Stripe.`, created_at: at },
    {
      order_id: order.id,
      kind: 'comment',
      author: 'seed-order',
      message: 'This is a demo order, not a real sale. Remove it with: npm run seed-order -- --remove',
      created_at: at
    }
  ]);

  // emailed_at is stamped so the tracking step is treated as already sent.
  await db
    .from('order_tracking_events')
    .insert({ order_id: order.id, status: 'confirmed', message: 'Order confirmed.', emailed_at: at, created_at: at });

  const when = daysAgo === 0 ? 'today' : daysAgo === 1 ? 'yesterday' : `${daysAgo} days ago`;
  const items = built.lines.map((l) => `${l.quantity}× ${l.title}`).join(', ');
  console.log(`\n  #${order.order_number} · ${money(built.total)} · ${when} (${at.slice(0, 10)})`);
  console.log(`     ${items}`);
  console.log(
    `     subtotal ${money(built.subtotal)}${built.discount > 0 ? ` − discount ${money(built.discount)}` : ''} = ${money(built.total)}`
  );
}

async function list(db) {
  const { data, error } = await db
    .from('orders')
    .select('order_number, total, currency, created_at, email')
    .contains('tags', [DEMO_TAG])
    .order('created_at', { ascending: false });
  if (error) fail(`Could not read the orders: ${error.message}`);
  if (!data?.length) {
    console.log('\nNo demo orders. Create some with:  npm run seed-order\n');
    return;
  }
  console.log(`\n${data.length} demo order(s):`);
  for (const o of data) {
    console.log(`  #${o.order_number} · ${o.currency} ${Number(o.total).toFixed(2)} · ${o.created_at.slice(0, 10)} · ${o.email}`);
  }
  console.log('');
}

async function remove(db) {
  const { data: orders, error } = await db.from('orders').select('id, order_number').contains('tags', [DEMO_TAG]);
  if (error) fail(`Could not read the orders: ${error.message}`);

  if (orders?.length) {
    // Line items, events and tracking rows are removed by the foreign keys.
    const { error: deleteError } = await db
      .from('orders')
      .delete()
      .in('id', orders.map((o) => o.id));
    if (deleteError) fail(`Could not delete the orders: ${deleteError.message}`);
    console.log(`\nDeleted ${orders.length} demo order(s): ${orders.map((o) => `#${o.order_number}`).join(', ')}`);
  } else {
    console.log('\nNo demo orders to delete.');
  }

  const { error: customerError } = await db.from('customers').delete().eq('email', DEMO_CUSTOMER.email);
  if (customerError) fail(`Could not delete the demo customer: ${customerError.message}`);
  console.log(`Deleted the demo customer ${DEMO_CUSTOMER.email}\n`);
}

// Only run when called directly, so the helpers above can be imported by tests.
if (process.argv[1] && import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  main().catch((e) => fail(e.message));
}
