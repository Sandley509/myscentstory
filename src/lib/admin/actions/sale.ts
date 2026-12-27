'use server';

import { requireStaff } from '@/lib/admin/auth';
import { revalidatePath } from 'next/cache';

export type BulkSale = { percent: number; label: string | null; startedAt: string } | null;

const MISSING_MIGRATION =
  'The sale tables are not in the database yet. Run supabase/migrations/0007_bulk_sale.sql in the Supabase SQL editor, then try again.';

/** The sale currently running, if any. */
export async function getBulkSale(): Promise<BulkSale> {
  const { supabase } = await requireStaff();
  const { data, error } = await supabase.from('bulk_sale').select('percent, label, started_at').maybeSingle();
  if (error || !data) return null;
  return { percent: Number(data.percent), label: data.label, startedAt: data.started_at };
}

/**
 * Puts every active product on sale.
 *
 * The original prices are snapshotted first, so ending the sale restores them
 * to the cent. Re-running with a different percentage re-prices from those
 * originals rather than discounting an already-discounted price.
 */
export async function applyBulkSale(percent: number, label: string | null): Promise<{ products: number; variants: number }> {
  const { supabase } = await requireStaff();

  if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) {
    throw new Error('Enter a discount between 1 and 99 percent.');
  }

  const { data, error } = await supabase.rpc('apply_bulk_sale', {
    pct: percent,
    sale_label: label?.trim() || null
  });
  if (error) {
    throw new Error(/does not exist|schema cache/i.test(error.message) ? MISSING_MIGRATION : error.message);
  }

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath('/', 'layout');
  return { products: Number(row?.products_changed ?? 0), variants: Number(row?.variants_changed ?? 0) };
}

/** Puts every price back exactly as it was before the sale started. */
export async function endBulkSale(): Promise<{ variants: number }> {
  const { supabase } = await requireStaff();

  const { data, error } = await supabase.rpc('end_bulk_sale');
  if (error) {
    throw new Error(/does not exist|schema cache/i.test(error.message) ? MISSING_MIGRATION : error.message);
  }

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath('/', 'layout');
  return { variants: Number(row?.variants_restored ?? 0) };
}
