# MyScentStory — website audit

**Date:** 27 December 2026
**Scope:** `myscentstory.net` — Next.js 15.5 (App Router), React 19, Supabase, Stripe, deployed on Vercel
**Method:** full read of the repository, a production build run and inspected locally, and live search checks.

A note on honesty before anything else: findings below are split into **verified** (I ran it and saw
the result) and **unverified** (could not be measured from here — listed so they are not mistaken for
clean passes). Nothing in this report is a guess dressed up as a measurement, and no traffic or
ranking outcome is promised.

---

## Scores

Scored on what was actually checked. Each score is justified by the findings in its section.

| Area | Score | Basis |
|---|---:|---|
| Technical SEO | 88 | Metadata, sitemap, robots, canonicals all present and correct; small gaps only |
| On-page SEO | 72 | Good structure, thin on written content and keyword targeting |
| AI search (GEO/AEO) | 70 | Strong schema; `llms.txt` was missing (now added), no FAQ content |
| Performance | 82 | System fonts, AVIF/WebP, ISR; real-world vitals unmeasured |
| Mobile | 80 | Responsive throughout; not tested on real devices |
| Structured data | 90 | Product, Offer, shipping, returns, breadcrumbs, search box — well above typical |
| Local SEO | 40 | No LocalBusiness presence; may be deliberate for an online-only shop |
| E-commerce SEO | 85 | Variants, availability, price, image sitemap all correct |
| Content strategy | 45 | Policy pages only; no editorial or buyer-guide content |
| Security | 62 → 88 | One critical hole and no security headers; both fixed in this pass |
| Accessibility | 84 | Skip link, focus states, reduced motion, broad ARIA already in place |
| Conversion | 78 | Clean funnel; trust signals and FAQ missing |
| Analytics | 86 | GA4/GTM with consent gating, abandoned carts, live visitors |
| Code quality | 87 | Typed, linted, clean build, sound RLS model |

---

## Critical and high findings

### 1. Public, unauthenticated file upload with service-role access — **CRITICAL** ✅ fixed

**File:** `src/app/api/upload/route.ts` (deleted)

**Evidence:** The route accepted `POST` from anyone on the internet, with no authentication, no rate
limit, no origin check and no CAPTCHA, then wrote the file to Supabase Storage using
`createServiceClient()` — the service-role key, which bypasses every RLS policy. The target bucket
`customer-uploads` is created as **public** in `supabase/migrations/0001_commerce.sql:409`.

I grepped the whole codebase for callers: there are none. The route is leftover starter-template code
— its own comment reads *"Customer photo uploads (custom mugs / printed gifts)"*, which is not your
business. It was dead code carrying a live hole.

**Business impact:** anyone could have filled your Supabase storage quota (a direct bill), hosted
arbitrary image files on infrastructure associated with your brand, or hammered the endpoint to drive
cost. Content type was taken from the client's own declaration, so the 10 MB/image-only limits were
advisory rather than enforced.

**Fix applied:** route deleted. Verified: `POST /api/upload` now returns **404**.

**Still for you to do:** the `customer-uploads` bucket itself still exists and is still public. I did
not drop it — deleting a bucket is destructive and needs your call. If you have never used it:

```sql
-- Check it is empty first
select count(*) from storage.objects where bucket_id = 'customer-uploads';
-- If 0, remove it
delete from storage.buckets where id = 'customer-uploads';
```

---

### 2. No security headers of any kind — **HIGH** ✅ fixed

**File:** `next.config.ts` (no `headers()`), no `vercel.json`

**Evidence:** The production build emitted no `Strict-Transport-Security`, `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` or CSP. Vercel terminates TLS but does not
add these for you.

**Business impact:** the admin could be framed by a hostile page (clickjacking — a real risk now that
it holds order and customer data); full URLs including order-tracking links leaked to third parties
via `Referer`; no protection against content-type confusion; no HSTS, so a first `http://` request
could be intercepted before the redirect.

**Fix applied** and verified against a running production build:

| Header | Storefront | Admin |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | same |
| `X-Content-Type-Options` | `nosniff` | same |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | same |
| `Permissions-Policy` | camera, mic, geolocation, FLoC all denied | same |
| `X-Frame-Options` | `SAMEORIGIN` | **`DENY`** |
| `X-Robots-Tag` | — | `noindex, nofollow` |
| `Content-Security-Policy-Report-Only` | full policy | full policy |

**The CSP is deliberately Report-Only.** An enforced CSP that is even slightly wrong breaks Stripe
checkout, which costs you money. Leave it reporting for a week, watch the Vercel logs for violations,
confirm nothing legitimate is blocked, then rename the header to `Content-Security-Policy` in
`next.config.ts` to enforce it. It currently allows Stripe, GTM, GA and Meta explicitly.

---

### 3. No `llms.txt` — **MEDIUM** ✅ fixed

**Evidence:** `/llms.txt` did not exist. AI assistants read a short factual file far more reliably
than they parse a rendered storefront.

**Fix applied:** added `src/app/llms.txt/route.ts`. It is **generated from your live settings and
collections**, not hand-written, so it cannot drift out of date or contain invented claims. It lists
your collections, your policy pages, the order-tracking route, and tells assistants to read price and
stock from the Product schema rather than quoting a cached figure. Verified: returns **200
text/plain**, cached one hour.

---

### 4. `robots.txt` allowed crawling of order-tracking URLs — **LOW** ✅ fixed

**File:** `src/app/robots.ts`

`/track` was crawlable. Order-tracking URLs are per-customer and have no business in an index.
Added to `disallow`, along with a `host` directive.

---

## Verified as already correct

Worth stating plainly, because a good audit should not invent problems:

- **Metadata** — every public route has `generateMetadata` or a static export. No page ships without a title and description.
- **Structured data** — `OnlineStore`, `WebSite` + `SearchAction`, `BreadcrumbList`, `CollectionPage` + `ItemList`, `Product` + `Offer`, `MerchantReturnPolicy`, `OfferShippingDetails` with real handling and transit times. This is genuinely above what most small stores ship.
  - I initially flagged `breadcrumbJsonLd` as written-but-never-rendered. **That was wrong** — it is emitted inside the `Breadcrumbs` component (`src/components/store/breadcrumbs.tsx:9`), which both product and collection pages use. Corrected rather than "fixed".
- **Sitemap** — dynamic, includes products, collections and policy pages, with `lastModified` and image entries for Google Images.
- **Headings** — one `<h1>` per rendered page. The two-`<h1>` counts on `/track` and collection pages are mutually exclusive branches, not duplicates. The product page's `<h1>` lives in `product-details.tsx:141`.
- **Fonts** — system stack only, no web-font download. No render-blocking font request and no layout shift from font swap. (Side note: `'Jost Variable'` is named in `globals.css:34` but never loaded, so it silently falls back to Century Gothic/Avenir. If you want Jost, it needs loading via `next/font`; if not, the name is harmless.)
- **Images** — `next/image` throughout the storefront with AVIF and WebP enabled. The three raw `<img>` tags are all in the admin, where it does not matter.
- **Accessibility** — skip link, `focus-visible` styles, `prefers-reduced-motion`, `lang` attribute, and 40+ ARIA attributes including `aria-modal`, `aria-live` and `aria-current`.
- **`/api/revalidate`** — correctly rejects without `REVALIDATION_SECRET`.
- **Admin authorisation** — owner-only team management enforced server-side *and* by RLS, not merely hidden in the UI.
- **Consent gating** — GTM, GA and Meta Pixel load only after cookie acceptance (Law 25 / GDPR).

---

## Remaining findings, not yet actioned

| # | Finding | Severity | Effort | Why it was not done in this pass |
|---|---|---|---|---|
| 5 | No FAQ content or `FAQPage` schema anywhere | High (GEO) | 2–3 h | Needs your real answers — shipping times, authenticity, returns. Invented answers would be worse than none. |
| 6 | `REVALIDATION_SECRET` passed as a URL query parameter (`src/lib/commerce/index.ts:813`) | Medium | 30 min | Secrets in query strings land in Vercel access logs. Should accept a header instead, keeping query support for compatibility. |
| 7 | No rate limiting on any public endpoint (`/api/track`, `/api/rates`, `/api/geo`) | Medium | 2 h | `/api/track` validates inputs well but can be spammed to pollute your analytics. Needs a decision on approach (Vercel KV costs money). |
| 8 | No `LocalBusiness` schema or location signals | Medium | 1 h | Only correct if you actually serve a Montreal market. Fabricating a storefront address would violate Google's guidelines and your own instruction not to invent locations. |
| 9 | No editorial content: buyer guides, notes explainers, comparisons | High (traffic) | ongoing | This is the single biggest organic-growth gap. See roadmap. |
| 10 | Product descriptions likely thin for search intent | Medium | ongoing | Could not assess quality — descriptions live in your database, not the repo. |
| 11 | No `Organization.sameAs` verified social profiles | Low | 15 min | Needs your real profile URLs. |

---

## Explicitly unverified

Marked as the brief requires, so none of these is mistaken for a pass:

- **Real Core Web Vitals** (LCP, INP, CLS, TTFB, FCP) — this workspace cannot reach `myscentstory.net` (network allowlist), so no field or lab measurement was taken. The build output and architecture look healthy, but that is an inference, not a measurement. Run PageSpeed Insights on the live URL for real numbers.
- **Production response headers on the live domain** — verified on a local production build, *not* on Vercel. Confirm after you deploy.
- **Real-device mobile testing** — not performed.
- **Indexation status** — a brand search returned no `myscentstory.net` results. For a domain this new that is expected and is *not* evidence of a problem; check Search Console for the authoritative answer.
- **Dependency CVE scan** — `npm audit` was not run against your lockfile in this pass.
- **Competitor analysis** — not performed. Doing it properly needs real competitor research rather than invented statistics, and the brief rightly forbids fabricating volumes or rankings.
- **Backlink profile** — no data source available here.

---

## 30 / 60 / 90-day roadmap

**Days 1–30 — foundations and trust**
1. Deploy this pass; confirm headers on the live domain.
2. Drop the `customer-uploads` bucket once you confirm it is empty.
3. Write a real FAQ page (8–12 questions from actual customer emails: authenticity, shipping times to Canadian provinces, returns on opened bottles, batch codes) and mark it up with `FAQPage`. This is the highest-value single piece of work on this list — it serves customers, converts, and is exactly what AI assistants quote.
4. Add `sameAs` links to your real social profiles.
5. Watch the CSP report-only logs; switch to enforcing.

**Days 31–60 — content that can rank**
6. Three to five buyer guides tied to genuine search intent: "eau de parfum vs eau de toilette", "how to make perfume last longer", "best winter fragrances". Write from your own product knowledge — thin AI-spun filler will hurt you.
7. Strengthen collection page copy; right now the categories carry one line each.
8. Internal linking from guides into collection and product pages.
9. Review product descriptions for depth and distinct intent.

**Days 61–90 — authority and measurement**
10. Compare before/after Core Web Vitals in Search Console.
11. Pursue genuine citations: Canadian fragrance communities, local business directories, supplier pages.
12. Review Search Console query data and build pages for the terms you are already surfacing for.
13. Consider Google Merchant Center if you are not already listed — your Product schema is already fit for it.

---

## Files changed in this pass

| File | Change |
|---|---|
| `src/app/api/upload/route.ts` | **deleted** — unauthenticated service-role upload endpoint |
| `next.config.ts` | added `headers()`: HSTS, nosniff, referrer, permissions, frame options, CSP report-only, admin `noindex` |
| `src/app/llms.txt/route.ts` | **new** — generated AI-readable store summary |
| `src/app/robots.ts` | disallow `/track`, add `host` |
| `AUDIT.md` | this report |

**Validation run:** `tsc --noEmit` clean · `eslint src` clean · `next build` compiled successfully ·
production server started and headers confirmed by request · `/llms.txt` returns 200 `text/plain` ·
`POST /api/upload` returns 404.
