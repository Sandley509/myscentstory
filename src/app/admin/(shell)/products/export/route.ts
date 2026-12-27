import { requireStaff } from '@/lib/admin/auth';
import { createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Downloads the whole catalogue as a CSV, one row per variant.
 *
 * The column names are exactly the ones the importer accepts, so the file
 * round-trips: export it, edit prices or descriptions in Excel, upload it
 * again through /admin → Products → Import.
 */

/** One CSV field: quoted when it has to be, so Excel reads it back correctly. */
function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEADERS = [
  'Handle', 'Title', 'Brand', 'Product Type', 'Gender', 'Concentration', 'Scent Family',
  'Size', 'Price', 'Compare-at Price', 'SKU', 'Barcode', 'Inventory',
  'Top Notes', 'Heart Notes', 'Base Notes',
  'Description', 'SEO Title', 'SEO Description', 'Tags', 'Collections', 'Status', 'Image URLs'
];

type VariantRow = {
  title: string | null; sku: string | null; price: number | string | null;
  compare_at_price: number | string | null; barcode: string | null;
  inventory_quantity: number | null; position: number | null;
};

export async function GET() {
  await requireStaff(); // throws for anyone who isn't signed-in staff

  const db = createServiceClient();
  const { data, error } = await db
    .from('products')
    .select(
      `handle, title, vendor, product_type, gender, concentration, scent_family,
       top_notes, heart_notes, base_notes, description_html, seo_title, seo_description,
       tags, status,
       product_variants (title, sku, price, compare_at_price, barcode, inventory_quantity, position),
       product_images (url, position),
       collection_products (collections (title))`
    )
    .order('title');

  if (error) {
    return NextResponse.json({ error: `Could not read the products: ${error.message}` }, { status: 500 });
  }

  const lines = [HEADERS.join(',')];

  for (const p of data ?? []) {
    const variants = [...((p.product_variants ?? []) as VariantRow[])].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0)
    );
    const images = [...((p.product_images ?? []) as { url: string; position: number | null }[])]
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((i) => i.url)
      .join(' | ');
    // Supabase types the nested join as an array; flatten whichever shape arrives.
    const collections = ((p.collection_products ?? []) as { collections: { title: string } | { title: string }[] | null }[])
      .flatMap((c) => (Array.isArray(c.collections) ? c.collections : c.collections ? [c.collections] : []))
      .map((c) => c.title)
      .filter(Boolean)
      .join(', ');
    // Markup would wreck a spreadsheet cell; the importer takes plain text back.
    const description = (p.description_html ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // A product with no variants still gets a row, so nothing silently vanishes.
    const rows = variants.length ? variants : [null];

    for (const v of rows) {
      lines.push(
        [
          p.handle, p.title, p.vendor, p.product_type, p.gender, p.concentration, p.scent_family,
          v?.title ?? '', v?.price ?? '', v?.compare_at_price ?? '', v?.sku ?? '', v?.barcode ?? '',
          v?.inventory_quantity ?? '',
          p.top_notes, p.heart_notes, p.base_notes,
          description, p.seo_title, p.seo_description,
          Array.isArray(p.tags) ? p.tags.join(', ') : (p.tags ?? ''),
          collections, p.status, images
        ]
          .map(cell)
          .join(',')
      );
    }
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(`\uFEFF${lines.join('\r\n')}`, {
    headers: {
      // The BOM makes Excel open accents (Privés, Hermès) correctly.
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="myscentstory-products-${stamp}.csv"`,
      'cache-control': 'no-store'
    }
  });
}
