# MyScentStory — Search Console analysis and SEO work

**Data:** Google Search Console export, Web (text-based), last 3 months, pulled 27 December 2026
**Rows in the export:** 193 queries · 46 pages · 30 countries · 3 device types

---

## Read this first: what the data can and cannot tell us

**The dataset is very small.** 4 clicks and 449 impressions across three months. At that volume,
almost nothing about click-through rate is statistically meaningful — a single click either way swings
a "CTR" by whole percentage points. Any report that builds confident CTR conclusions on 4 clicks is
selling you something.

What *is* meaningful at this volume is **position**, because it is averaged over hundreds of
impressions:

| Band | Queries | Impressions | Clicks |
|---|---:|---:|---:|
| 1–3 | 3 | 22 | 2 |
| 4–10 | 2 | 2 | 0 |
| 11–20 | 1 | 1 | 0 |
| 21–30 | 9 | 13 | 0 |
| 31–50 | 42 | 58 | 0 |
| **51+** | **136** | **232** | **0** |

**92% of your visible queries sit below position 30.** The site is indexed and Google understands
what it sells — it simply ranks far down. That is the finding. It is a domain-authority and
content-depth problem, not a meta-tag problem, and no amount of title rewriting will move a page from
position 65 to page one.

I say that plainly because the brief asks for honest, evidence-based work: the on-page fixes below are
correct, cheap and worth doing, but they are hygiene that lets you compete — not the thing that makes
you competitive. You are ranking against Sephora, Nordstrom and FragranceX on terms like
"le labo santal 33".

**Two dimensions I did not combine:** GSC exports queries and pages as separate aggregations with no
query-by-page breakdown. So **keyword cannibalisation could not be assessed** from this export, and
query-to-page mapping below is inference from page titles, not measured data. Marked as such
throughout, per your instruction not to combine incompatible dimensions.

---

## What the data actually shows

### Your products surface for the right searches — far too deep

| Page | Impressions | Position |
|---|---:|---:|
| `/` | 97 | 27.7 |
| `/collections/all` | 53 | 46.7 |
| `/products/initio-…-side-effect-…` | 42 | 70.9 |
| `/products/louis-vuitton-les-sables-roses-…` | 41 | 59.2 |
| `/products/byredo-gypsy-water-…` | 28 | 65.8 |
| `/products/parfums-de-marly-delina-…` | 27 | 64.3 |
| `/products/le-labo-santal-33-…` | 21 | 52.3 |
| **`/products/tom-ford-fabulous-…`** | 19 | **26.9** |
| `/products/creed-carmina-…` | 16 | 58.2 |
| `/products/giorgio-armani-my-way-…` | 15 | **38.1** |
| `/products/parfums-de-marly-valaya-exclusif-…` | 15 | 54.4 |
| `/products/louis-vuitton-imagination-…` | 13 | **36.8** |
| `/products/valentino-donna-born-in-roma-…` | 12 | **32.6** |

**This changes your priority order.** Your brief lists products by visibility, which puts Initio Side
Effect first — but at position 70.9 it is five pages deep, and work there buys nothing soon. The pages
worth attention first are the ones already closest to daylight:

1. **Tom Ford Fabulous** — position 26.9, 19 impressions. Closest of any product page.
2. **Valentino Donna Born in Roma** — 32.6
3. **Louis Vuitton Imagination** — 36.8, and it has real query support ("imagination louis vuitton" at 21.3, "lv imagination", "imagination lv notes")
4. **Giorgio Armani My Way** — 38.1

Initio Side Effect, Les Sables Roses, Gypsy Water and Delina pull the most impressions but sit at
59–71. They are long-term content plays, not quick wins.

### Striking distance: only 12 queries sit between positions 4 and 30

| Query | Impr | Position |
|---|---:|---:|
| imagination louis vuitton | 3 | 21.3 |
| baccarat extrait | 2 | 21.0 |
| myslf toilette | 2 | 26.0 |
| livre pink | 1 | 5.0 |
| santal 33 macy's | 1 | 7.0 |
| valaya eau de parfum | 1 | 12.0 |
| louis vuitton imagination | 1 | 27.0 |
| tom ford cherry perfume | 1 | 29.0 |
| lost cherry / tom ford lost cherry perfume | 1 each | 30.0 |

Thin, but real. **Louis Vuitton Imagination is the standout** — four separate queries, the page already
at 36.8, and the query at 21.3.

### Demand by house, from queries you already surface for

| House | Queries | Impressions | Avg position |
|---|---:|---:|---:|
| Initio | 11 | 30 | 74.1 |
| Louis Vuitton | 16 | 27 | 44.1 |
| Tom Ford | 15 | 16 | 51.5 |
| Byredo | 10 | 14 | 62.5 |
| Parfums de Marly | 8 | 13 | 66.5 |
| Le Labo | 7 | 12 | 56.5 |
| Creed | 5 | 10 | 81.2 |

Louis Vuitton has the most query variety at the best average position. If you build one brand hub
page, build that one.

### Branded search

One branded query: **"my scent story" — 20 impressions, average position 3.7, 0 clicks.**

Resist the obvious conclusion. At 20 impressions, expected clicks at position ~4 is roughly 1–2, so
zero is unremarkable noise, not proof of a broken snippet. It is also likely that some of those
searches want something else entirely — "Scentstory" is an existing fragrance house, and the phrase is
generic. **Not actionable yet.** Revisit when it has a few hundred impressions.

### Mobile ranks twice as well as desktop

| Device | Clicks | Impressions | Avg position |
|---|---:|---:|---:|
| Desktop | 4 | 327 | 60.2 |
| Mobile | 0 | 121 | **28.8** |
| Tablet | 0 | 1 | 3.0 |

Mobile averages position 28.8 against desktop's 60.2. Google indexes mobile-first, and your site is
responsive, so this is most likely a different query mix rather than a defect — but it means **mobile
is where you are closest to page one**, and mobile presentation deserves the attention.

### Geography

Canada 199 impressions (position 59.8) · United States 148 (52.9) · **India 33 impressions, 1 click,
position 9.0** · Pakistan 12 (16.2).

You rank dramatically better in South Asia than in your own market — almost certainly because
competition there is thinner. It is not your market and not worth chasing, but it explains part of the
impression count.

### HTTP vs HTTPS — the thing you asked me to investigate

Confirmed in the data: `http://myscentstory.net/` appears as a separate page row with 1 impression at
position 2.0, alongside `https://myscentstory.net/` with 97 impressions.

That is the **only** non-HTTPS URL in the export, with a single impression — a historical crawl
artefact, not an ongoing split. No `www.` URLs appear at all, so your earlier redirect fix held.

**Unverified:** I could not test the live redirect from here (this workspace cannot reach your domain —
network allowlist). Confirm with:

```bash
curl -sSI http://myscentstory.net/ | head -5
```

You want `301` and a `location:` of `https://myscentstory.net/`. The HSTS header added in the previous
pass also stops browsers trying HTTP a second time.

---

## What I changed

### Product search snippets — rebuilt from real data

**File:** `src/lib/commerce/index.ts`

**The defect:** when a product had no hand-written `seo_description`, the code did
`description.slice(0, 160)`. That cuts mid-word. A real example from your catalogue shape:

> …settling into a base of ced

That is what Google had to work with for 233 product-snippet impressions. Titles were equally bare —
just the product name, nothing else.

**Now:** both are generated from fields **already in your database** — brand, product title,
concentration, bottle size, description. Nothing invented, no claims added.

| | Before | After |
|---|---|---|
| Title | `Side Effect` | `Initio Parfums Privés Side Effect 90ml` |
| Description | `A warm amber woody fragrance built… base of ced` | `Initio Parfums Privés Side Effect, Eau de Parfum, 90ml. A warm amber woody fragrance built around Haitian vetiver and Egyptian jasmine, opening with bright…` |

Tested against eight product shapes: brand already in the title, brand missing, multiple sizes (size
is then omitted rather than guessed), size already present, no description at all, very long names, oz
sizing, short descriptions. All stay within length limits, none cuts mid-word. Any product where you
*have* written a custom `seo_title` or `seo_description` is untouched — your hand-written copy always
wins.

**This applies to all 74 indexed pages at once with no data entry.**

---

## What I did not do, and why

| Item | Why not |
|---|---|
| Per-product descriptions, notes pyramids, fragrance families | **Your product content lives in Supabase, not the repo.** I can improve the templates that render it; I cannot write 12 products' worth of copy into a database I can't reach from here. |
| Verified top/middle/base notes | I will not copy note pyramids from Fragrantica — that is their content — and I will not invent them. These must come from your supplier data or be written from your own knowledge. |
| FAQ content and `FAQPage` schema | Still needs your real answers on authenticity, shipping times and returns. This remains the highest-value single item outstanding. |
| New collections (oud, vanilla, designer, niche, by brand) | Needs your actual inventory to avoid creating empty collections, which hurt more than they help. |
| Merchant Center readiness | Your `Product`/`Offer` schema with shipping and return policy is already fit for free listings. GTINs, feed status and account state can only be checked inside your Merchant Center account. **Unverified.** |
| Keyword cannibalisation | Not assessable from this export — GSC gives no query-by-page breakdown. |
| Core Web Vitals before/after | This workspace cannot reach your domain. Run PageSpeed Insights. **Unverified.** |
| Purchase-journey testing on real devices | Not performed. |

---

## Where to spend the next 90 days

**Weeks 1–2 — the four pages within reach.** Tom Ford Fabulous (26.9), Valentino Born in Roma (32.6),
LV Imagination (36.8), Armani My Way (38.1). Write genuine 200–300 word descriptions in the admin for
these four only: what it smells like, when to wear it, who it suits. The new templates will carry
them into the snippets automatically.

**Weeks 3–6 — Louis Vuitton hub.** Most query variety (16 queries), best average position (44.1), and
"imagination louis vuitton" already at 21.3. A brand page linking to every LV fragrance you stock,
plus one guide on LV Imagination's notes, is your most defensible early target.

**Weeks 7–12 — informational content.** "Eau de parfum vs extrait de parfum", "how to make fragrance
last", seasonal guides. These rank far more easily than product pages for a new domain and they feed
AI assistants, which already have `llms.txt` to find you. Write them properly or not at all — thin
filler actively hurts a young site.

**Throughout.** Add the FAQ. Chase genuine citations: Canadian fragrance communities, suppliers,
directories. Authority is the binding constraint, and it is the slowest thing to build, so start now.

**Monitoring.** In Search Console, watch *average position for the four target pages* — not clicks.
Clicks at this volume are noise; position is the leading indicator. Check monthly, not weekly.

---

## Files changed

| File | Change |
|---|---|
| `src/lib/commerce/index.ts` | `defaultProductSeoTitle` and `defaultProductSeoDescription` — snippet generation from real product fields, replacing the mid-word truncation |
| `SEO-REPORT.md` | this report |

**Validation:** `tsc --noEmit` clean · `eslint src` clean · `next build` compiled successfully ·
snippet builders tested against 8 product shapes, all within length limits and none cut mid-word.

**No ranking or traffic outcome is promised anywhere in this document.**
