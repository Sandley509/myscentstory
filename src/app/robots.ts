import { siteUrl } from '@/lib/site';
import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Search and AI crawlers are both welcome on the storefront; the admin,
      // the checkout and the internal APIs are not for them.
      { userAgent: '*', allow: '/', disallow: ['/admin', '/checkout', '/api/', '/track'] }
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl
  };
}
