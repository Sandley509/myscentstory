import type { NextConfig } from 'next';

// Product images and customer uploads are served from Supabase Storage.
const supabase = (() => {
  try {
    const u = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
    // http is only for a Supabase running on your own computer (supabase start).
    return u ? { hostname: u.hostname, port: u.port, protocol: u.protocol === 'http:' ? ('http' as const) : ('https' as const) } : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      ...(supabase ? [{ ...supabase, pathname: '/storage/v1/object/public/**' }] : []),
      // Covers hosted Supabase projects generally; add your own CDN here.
      { protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/v1/object/public/**' }
    ]
  },
  experimental: {
    serverActions: { bodySizeLimit: '4mb' }
  },

  async headers() {
    // Sent on every response. Vercel terminates TLS but adds none of these.
    const base = [
      // Browsers remember to use HTTPS for a year, so a http:// link can't be
      // downgraded or intercepted on the way to the redirect.
      { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
      // Stops a file being treated as a type it isn't (e.g. a stored image run as a script).
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      // Don't leak the full URL (search terms, order links) to other sites.
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      // Nothing here needs these, so refuse them outright.
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
      { key: 'X-DNS-Prefetch-Control', value: 'on' }
    ];

    return [
      {
        source: '/:path*',
        headers: [
          ...base,
          // The storefront may be framed by nobody; Stripe frames us nowhere.
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Report-only on purpose: watch the Vercel logs for a week, confirm
          // nothing legitimate is blocked, then rename this to
          // 'Content-Security-Policy' to start enforcing it.
          {
            key: 'Content-Security-Policy-Report-Only',
            value: [
              "default-src 'self'",
              // Stripe, Google Tag Manager and Meta need inline + their own hosts.
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://www.googletagmanager.com https://connect.facebook.net",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://*.supabase.co https://www.googletagmanager.com https://www.google-analytics.com https://www.facebook.com",
              "font-src 'self' data:",
              "connect-src 'self' https://*.supabase.co https://api.stripe.com https://www.google-analytics.com https://analytics.google.com https://www.facebook.com",
              "frame-src https://js.stripe.com https://hooks.stripe.com",
              "form-action 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              'upgrade-insecure-requests'
            ].join('; ')
          }
        ]
      },
      {
        // The admin is never legitimately embedded anywhere, and must not be
        // indexed even if a link to it leaks.
        source: '/admin/:path*',
        headers: [
          ...base,
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' }
        ]
      }
    ];
  }
};

export default nextConfig;
