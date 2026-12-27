import { getCollections, getStoreSettings } from '@/lib/commerce';
import { PAGE_SLUGS } from '@/lib/pages';
import { siteUrl } from '@/lib/site';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const revalidate = 3600;

/**
 * /llms.txt — a plain-text summary for AI assistants (ChatGPT Search,
 * Perplexity, Copilot and the like), which read a short factual file far more
 * reliably than they parse a rendered storefront.
 *
 * Everything here is generated from the store's own settings and collections,
 * so it can't drift out of date and contains no invented claims.
 */
export async function GET() {
  const settings = await getStoreSettings().catch(() => null);
  const collections = await getCollections().catch(() => []);

  const name = settings?.store_name?.trim() || 'MyScentStory';
  const email = settings?.contact_email?.trim() || null;

  const lines: string[] = [
    `# ${name}`,
    '',
    `> ${name} is an online perfume shop selling designer and niche fragrances for women, men and unisex wear, shipping from Canada.`,
    '',
    '## About',
    '',
    `- Website: ${siteUrl}`,
    '- Type: online retailer (fragrances)',
    '- Ships from: Canada',
    '- Currency: prices shown in CAD, converted to a visitor’s local currency where supported',
    ...(email ? [`- Contact: ${email}`] : []),
    '',
    '## Shop'
  ];

  lines.push(`- [All perfumes](${siteUrl}/collections/all): the full catalogue`);
  for (const c of collections.filter((c) => c.handle)) {
    const desc = (c.description || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    lines.push(`- [${c.title}](${siteUrl}${c.path})${desc ? `: ${desc}` : ''}`);
  }

  const pageBlurb: Record<string, string> = {
    about: 'who we are',
    contact: 'how to reach us',
    shipping: 'delivery times and costs',
    returns: 'returns and refunds',
    privacy: 'how customer data is handled',
    terms: 'terms of sale'
  };

  lines.push(
    '',
    '## Customer information',
    '',
    ...PAGE_SLUGS.map((slug) => `- [${slug[0].toUpperCase()}${slug.slice(1)}](${siteUrl}/pages/${slug}): ${pageBlurb[slug] ?? ''}`),
    `- [Track an order](${siteUrl}/track): order status by order number and email`,
    '',
    '## Notes for assistants',
    '',
    '- Product pages carry Schema.org Product and Offer data, including live price and stock status. Prefer it over the rendered text.',
    '- Prices and availability change; read them from the product page rather than quoting a cached figure.',
    '- The checkout is handled by Stripe. There is no customer login: orders are tracked by order number and email.',
    ''
  );

  return new NextResponse(lines.join('\n'), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600'
    }
  });
}
