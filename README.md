# MyScentStory

Online perfume store: a **Next.js storefront** on a **Supabase + Stripe** backend with a Shopify-style
**admin at `/admin`**. Built to be found on Google and to plug into Google Merchant Center and
Facebook / Instagram Shops.

```
src/
  app/
    (store)/            Storefront: home, /collections/[handle], /products/[handle], /search, /pages/[slug]
    feeds/              /feeds/google.xml and /feeds/meta.xml (product feed)
    admin/              Admin: orders, products, customers, discounts, settings
    api/                Stripe webhook, image upload, revalidate
    sitemap.ts, robots.ts, manifest.ts
  components/store/     Header, footer, product card, product page, cart drawer, tracking
  lib/
    site.ts             Brand copy, socials, return window, delivery estimates  ← edit this
    pages.tsx           Shipping / returns / privacy / terms / contact / about text  ← review this
    seo.ts              Structured data (JSON-LD) for Google
    feed.ts             Google / Meta product feed
    track.ts            GA4, Google Ads and Meta Pixel events
    commerce/           Data layer (products, cart, checkout, orders)
scripts/create-admin.mjs  npm run create-admin: creates your admin login
supabase/
  migrations/0001_commerce.sql          Core schema
  migrations/0002_perfume_merchant.sql  Fragrance fields + barcode
  migrations/0003_site_content.sql      Editable storefront content (/admin → Online store)
  seed.sql                              Collections + two draft sample perfumes
```

## Run it

1. `npm install`
2. `cp .env.example .env.local`
3. `npm run dev` → storefront on `http://localhost:3000`, admin on `/admin`.

Without Supabase keys the store runs on an invented demo catalogue (`src/lib/commerce/mock.ts`) so
you can see every page straight away. The demo disappears as soon as Supabase is connected.

### Supabase (about 10 minutes)

1. Create a project at supabase.com.
2. **SQL Editor → New query** → run `supabase/migrations/0001_commerce.sql`, then
   `0002_perfume_merchant.sql`, then `0003_site_content.sql`, then `0004_tracking_emails_offers.sql`, then `0005_analytics_abandoned_carts.sql`, then (optional)
   `supabase/seed.sql`. Already live? Run the ones you haven't run yet; each is safe to run twice.
3. **Project Settings → API** → copy the project URL, the anon/publishable key and the
   service_role/secret key into `.env.local`.
4. Create your admin login: `npm run create-admin` (see below).
5. **Authentication → Providers → Email** → turn off public sign-ups, so only you can create accounts.

### Stripe (about 10 minutes)

1. Copy your secret key into `STRIPE_SECRET_KEY`.
2. **Developers → Webhooks → Add endpoint**
   - URL `https://YOUR-DOMAIN/api/stripe/webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.expired` (abandoned carts), `charge.refunded`
   - Put the signing secret in `STRIPE_WEBHOOK_SECRET`.
3. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
4. Turn on **Settings → Customer emails → Successful payments** so customers get receipts.
5. Taxes: enable **Stripe Tax**, add your registrations, then tick “Calculate taxes automatically”
   in /admin → Settings.

## Your admin account

Create it once, from the project folder, after Supabase is set up and `.env.local` is filled in:

```bash
npm run create-admin
```

It asks for your email, your name and a password (typed hidden, at least 8 characters), creates the
account already confirmed and makes it the store **owner**. Then sign in at
`https://YOUR-DOMAIN/admin/login` (locally: `http://localhost:3000/admin/login`).

- Forgot the password? Run `npm run create-admin` again with the same email: it sets the new password.
- Team accounts: add them in /admin → Settings → Team, or `npm run create-admin -- --role staff`.
  A **manager** can do everything in the admin except add, change or remove team members; only an
  **owner** can do that.
- Without the script: Supabase → Authentication → Users → Add user (tick *Auto Confirm*), then in the
  SQL editor:
  ```sql
  insert into public.staff (user_id, email, name, role)
  select id, email, 'Owner', 'owner' from auth.users where email = 'you@example.com';
  ```

## Importing products from Excel

/admin → Products → **Import** brings in products, their photos and their categories in one go:

1. **Choose Excel file** — one product per row.
2. **Choose photo folder** — pick the folder holding every photo named in the *Image files* column.
   Nothing is uploaded yet; the photos are matched by file name.
3. **Check the preview** — one row per product with its Handle, Title, Category and photo thumbnails,
   then click Import. Photos go to your own Supabase storage.

- Required columns: **Title** and **Price**. **Collections** is the category (it's created if it doesn't
  exist yet) and **Image files** lists the photo file names separated by `;`, first one = main photo.
  File names are matched exactly apart from capitals and spacing; .jpg, .jpeg, .png and .webp all work.
- A product whose photo is missing from the folder, or whose photo is also listed by another product,
  is shown **in red with the exact file name and is not imported** — photos are never skipped quietly.
- After the import you get a summary: products created, products updated, photos attached, and any
  failures with the reason.
- Several sizes: extra rows with the same **Handle**, filling only Size, Price, SKU, Barcode, Inventory.
- Importing again is safe: a product whose Handle already exists is updated, never duplicated, and its
  photos are replaced by the ones in the sheet (so they never pile up).
- Shopify product exports work too (Vendor, Body (HTML), Variant Price, Option1 Value, Image Src...).

## Adding a perfume (what Google and Meta need)

In /admin → Products → Add product, fill in:

| Field | Why it matters |
|---|---|
| Title | e.g. “Sauvage Eau de Parfum”. Becomes the page title and the ad title. |
| Brand (vendor) | Required by Google and Meta. Shown above the title. |
| Media | A real photo (JPG/PNG/WebP, at least 800×800, plain background). Products without a photo are left out of the feed. |
| Variants → Size | One variant per bottle size, each with its own price. |
| Compare-at price | Shows the crossed-out price and “x% off”; sent to Google as a sale price. |
| Barcode | The UPC/EAN on the box. Branded perfumes are matched by it; missing barcodes limit Shopping visibility. |
| Fragrance details | For her/him/unisex, concentration, scent family and notes. Shown on the page and in structured data. |
| Search engine listing | Optional custom Google title (70 chars) and description (160 chars). |

Tags with a meaning: `new` and `bestseller` add a badge, `hidden` removes the product from listings.
Collections with handles `for-her`, `for-him`, `unisex`, `gift-sets` fill the menu (created by the seed).

## Order emails and tracking

Customers get a **confirmation email** as soon as Stripe confirms payment, and a **shipping email**
each time you post an update. Emails go through [Resend](https://resend.com):

1. Sign up, then **Domains → Add domain** → `myscentstory.net` and add the DNS records it shows.
2. **API Keys → Create** → put it in `RESEND_API_KEY`. Keep `EMAIL_FROM` on the verified domain.
3. /admin → Settings shows "Order emails (Resend)" as ready once it works.

Shipping an order: /admin → Orders → open the order → **Fulfil**. Pick the carrier, paste the tracking
number (the carrier link is filled in for you) and leave "Email the customer" ticked. Later updates
(in transit, out for delivery, delivered, problem) go in the **Shipment tracking** card on the same
page; each can be emailed. "Delivered" also marks the order fulfilled.

Customers track at **/track** with their order number and email (both are needed so nobody can
look up someone else's order). The emails and the order-success page carry a private link that opens
the tracking page directly.

### Checkout on your own page

Shoppers pay at **/checkout**, inside the store's own header and footer — Stripe's form is embedded
there, so nobody is sent to a stripe.com page. Card fields still live in Stripe's iframe, so card
numbers never reach this code and you stay on the light PCI questionnaire (SAQ-A).

This needs **`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`** (Stripe → Developers → API keys → *Publishable
key*, `pk_live_…` or `pk_test_…`). Without it, /checkout falls back to redirecting to Stripe's hosted
page, exactly as before — so nothing breaks if you deploy before adding the key.

The name and logo on the payment form come from Stripe, not from this code: set them in
Stripe → Settings → **Business** (public business name) and **Branding** (logo, colours, font).

### Paid on Stripe but no order in the admin?

That means the webhook didn't reach the site. The order is not lost:

- Shoppers who land on the thank-you page have their order created there as a fallback.
- For the rest, /admin → Orders → **Check Stripe for missing orders** pulls in any paid payment
  from the last 14 days that isn't recorded here, and sends its confirmation email. Running it
  twice is safe; it never duplicates an order.

Then fix the webhook itself, or every order needs the button. In Stripe → Developers → Webhooks,
open your endpoint and look at the recent deliveries:

| What you see | What it means |
|---|---|
| No endpoint at all | Create it — URL and events are listed above |
| 400 "Webhook not configured" | `STRIPE_WEBHOOK_SECRET` isn't set on the deployment |
| 400 "Invalid signature" | The signing secret doesn't match this endpoint, or test/live are mixed up |
| 404 | Wrong URL; it must end in `/api/stripe/webhook` |
| 500 | The site was reached but saving failed — check the Vercel logs |
| No deliveries listed | The payment happened in Stripe's other mode (test vs live) |

Remember that Vercel only picks up environment variables on a **redeploy**.

### Google Tag Manager

Set `NEXT_PUBLIC_GTM_ID` to your container (`GTM-XXXXXXX`). The container loads only
after the visitor accepts cookies, like every other tag here.

The store pushes GA4 ecommerce events onto the dataLayer — `view_item`, `add_to_cart`,
`begin_checkout` and `purchase`, each with an `ecommerce` object — so your GTM tags can
trigger on them without any extra code.

Use GTM **or** `NEXT_PUBLIC_GA_ID`, not both: GA4 configured in both places counts every
page view twice.

## Order alerts on your phone

A new order buzzes your phone like an app notification. No SMS provider, no phone number, no monthly
fee — it rides the browser's own push service.

**Set it up once:**

1. Generate your key pair (any machine, once):
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Put the pair in your environment (`.env.local` locally; on Vercel, Settings → Environment
   Variables → *Production*). The public key goes in **twice**, under both names:
   ```ini
   VAPID_PUBLIC_KEY="BM…"
   VAPID_PRIVATE_KEY="…"              # mark this one "Sensitive" on Vercel
   NEXT_PUBLIC_VAPID_PUBLIC_KEY="BM…" # same value as VAPID_PUBLIC_KEY
   ```
3. Run `supabase/migrations/0006_order_push_alerts.sql` in the Supabase SQL editor.
4. Redeploy, then on each phone: open `/admin/settings` → **Order alerts** → *Turn on alerts* and
   accept the browser prompt. **Send a test** confirms it.

**On an iPhone or iPad** Apple only allows notifications for installed sites, so first open the admin
in Safari, tap *Share → Add to Home Screen*, then turn alerts on from that home-screen icon. The
settings page says so when it detects an iPhone.

Each phone or computer you switch on is its own device, and Settings shows how many are connected.
Alerts are sent the moment Stripe confirms payment — and also by the "Check Stripe for missing orders"
button, so an order recovered later still reaches you. Each order alerts once: the first delivery
stamps `orders.staff_notified_at`, so a replayed Stripe webhook can't buzz you twice. Tapping an alert
opens that order in the admin, reusing an admin tab if one is already open.

If a phone is wiped, reinstalled, or its notification permission is revoked, the push service reports
the device as gone and it is removed automatically — nothing to clean up.

## Two-step verification (admin login)

Your admin password alone is no longer enough, once you switch this on: logging in also asks for the
six-digit code from an authenticator app. Turn it on at **/admin → Your account → Two-step
verification**.

1. Press *Turn on two-step verification* and scan the QR code with Google Authenticator, Authy, or
   the authenticator built into your password manager. (Can't scan? The key is printed underneath to
   type in by hand.)
2. Enter the six digits to confirm. Until you do, nothing changes.
3. **Save the backup codes it then shows you.** They appear once. Each one logs you in a single time
   if your phone is lost or wiped.

From then on, `/admin/login` asks for the password, then the code. "Lost your phone?" on that screen
takes a backup code instead.

It is enforced on the server, not just hidden in the UI: every admin page and every admin action
re-checks that this session cleared the second step, so a session that stopped at the password can't
reach the dashboard, the orders, or any server action — even by URL.

Backup codes ride on Supabase's `auth.mfa.recoveryCodes` API, which ships behind an opt-in flag
(`auth: { experimental: { recoveryCodes: true } }` in `src/lib/supabase/client.ts`). Supabase marks it
experimental, so a future release could change it. If it ever stops working, two-step verification
itself is unaffected — only the backup codes — and the escape hatch below still gets you in.

**If you lose the phone and the backup codes**, run this on your own computer, where `.env.local`
holds the service-role key:

```bash
npm run disable-2fa -- --email you@example.com
```

That strips the second step from the account so the password gets you in; turn it back on straight
away. It only works for someone who already has your service-role key, which is also why that key
must never be committed or shared.

Other team members can switch it on for themselves the same way, from their own account page. It is
per-person, not store-wide.

## Demo orders (for testing the admin)

An empty dashboard is hard to judge, so there's a script that drops believable orders into the store:

```bash
npm run seed-order                     # two CA$415 orders — one today, one two days ago
npm run seed-order -- --total 250      # one CA$250 order, today
npm run seed-order -- --total 250 --days-ago 5
npm run seed-order -- --list           # what demo data exists right now
npm run seed-order -- --remove         # delete it all again
```

They are placed by a made-up Montreal customer, **Camille Beauchamp**, and every order is tagged
`demo` so you can tell them apart from real sales at a glance (and so `--remove` can find them).
Line items are picked from your real catalogue at their real prices; whatever the chosen bottles
overshoot the requested total by is recorded as a manual discount, so the order adds up exactly.

Three things make them safe to leave lying around:

- the customer's address is `@example.com`, a reserved domain that cannot receive mail, so
  fulfilling a demo order can't email a real person;
- each order is stamped as already emailed and already alerted, so no confirmation email and no
  phone notification ever fires for it;
- stock is **not** decremented, so demo orders don't eat real inventory.

`--remove` deletes the orders, their line items, timeline and tracking rows, and the demo customer.
Your real orders are never touched.

## Analytics and live view

/admin → **Analytics** shows sessions, visitors, page views, conversion rate, sales, a conversion funnel
(sessions → added to cart → reached checkout → purchased), top pages, where visitors came from, countries
and devices, for today or the last 7, 30 or 90 days. **Live view** shows who is on the store right now
(active in the last 5 minutes) and refreshes every 10 seconds.

Visits are counted in your own Supabase database (migration `0005`), with no outside tracker. No IP
address is stored; bots are ignored; data older than 13 months is deleted automatically.

## Abandoned carts

/admin → **Orders → Abandoned carts** lists carts with items left for over an hour without buying,
with the value left behind. The email comes from the welcome offer, a first-order discount, or what the
shopper typed at Stripe before leaving (that needs the `checkout.session.expired` webhook event; unpaid
Stripe checkouts expire after one hour). **Send reminder** emails the shopper their cart with a private
link that restores it on any device. Reminders are only sent when you click, and include how to opt out.

## Maintenance mode

Set `MAINTENANCE_MODE=on` to show shoppers a "back soon" page (HTTP 503, so Google knows it's temporary).
The admin, the Stripe webhook and your product feeds keep working, and **you can still browse the store
once you're logged in to /admin** (log in first, then open the store). Set it back to `off` to reopen.
On Vercel: **Settings → Environment Variables**, change the value, then **Deployments → Redeploy**.
Locally: edit `.env.local` and restart `npm run dev`.

## Currency converter

Shoppers see prices in their own currency, picked from the country their connection comes from
(Vercel, Cloudflare and Netlify provide it automatically). They can change it in the header.
Rates come from open.er-api.com and refresh every 6 hours. **Payment is always taken in CAD**; the
product page and cart say so. Google, Meta and search engines always see CAD prices.
Optional: turn on **Stripe → Settings → Adaptive Pricing** to let Stripe charge in the local currency.
`EXCHANGE_RATES_URL` can point to a different rates provider with the same response format.

## First-order offer (10% off)

First-time visitors see a popup after a few seconds offering **WELCOME10**. Giving an email adds
them to the newsletter list and the code applies to their cart automatically. The code is
"first order only": checkout asks for the shopper's email and refuses it if that email already has
a paid order. Edit the popup text or turn it off in /admin → **Online store → Welcome offer**;
edit the code itself in /admin → **Discounts**.

## Editing the storefront without code

/admin → **Online store** edits the top menu (wording, order and where each link goes), the announcement bar, the main banner (photo, heading, text, button),
the promo band, the home page section headings, the category tiles (which collection each opens, its name and photo), the social links and the home page's Google title and
description. Changes go live on save. It needs `supabase/migrations/0003_site_content.sql`.
The default banner photo is `public/banners/hero.jpg`.

The photo across the top of a category page (For her, For him, Unisex…) is that collection's own
**Banner photo**: /admin → Products → Collections → open the collection. The same photo is used for its
home page tile and when the page is shared. Without one the store draws its bottle artwork.
*All perfumes* isn't a collection, so its banner lives in /admin → Online store → **All perfumes page**.

## SEO: what is built in

- Server-rendered pages with one `<h1>`, clean Shopify-style URLs (`/products/…`, `/collections/…`).
- Unique title, meta description, canonical URL and Open Graph tags per page.
- JSON-LD: `Product` with price, stock, brand, GTIN, shipping and return policy; `BreadcrumbList`;
  `CollectionPage`; `OnlineStore`; `WebSite` with search box.
- `/sitemap.xml` (with product images) and `/robots.txt`. Search result pages are `noindex`.
- Home and product pages are cached and refreshed every 5 minutes, and at once on save in the admin.
- Shipping, returns, privacy, terms and contact pages, which Merchant Center requires.

## Going live on Google and Meta

Set `NEXT_PUBLIC_SITE_URL` to the real domain first; every URL below is built from it.

**Google Search Console** — add the domain, paste the HTML-tag code into
`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, redeploy, verify, then submit `/sitemap.xml`.

**Google Merchant Center** (free listings + Shopping ads)
1. Create the account, verify and claim the website (same verification tag).
2. Business info: address, customer-service contact. Shipping and returns: enter the same values as
   /admin → Settings and `src/lib/site.ts`.
3. Products → Feeds → Add feed → *Scheduled fetch* → `https://YOUR-DOMAIN/feeds/google.xml`, daily.
4. Link Merchant Center to Google Ads when you are ready to run Shopping / Performance Max campaigns.

**Facebook & Instagram Shop**
1. Meta Business Settings → Brand safety → Domains → add the domain, paste the meta-tag value into
   `NEXT_PUBLIC_FACEBOOK_DOMAIN_VERIFICATION`.
2. Commerce Manager → Catalog → Data sources → Data feed → *Scheduled feed* →
   `https://YOUR-DOMAIN/feeds/meta.xml`.
3. Create the shop with “Checkout on your website”. Connect the Instagram business account.

**Tracking for ads** — set `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_ADS_ID` (+ purchase label) and
`NEXT_PUBLIC_META_PIXEL_ID`. The store then sends view item, add to cart, begin checkout and purchase
with the same product ids as the feed, which is what dynamic remarketing needs. Tags load only after
the visitor accepts the cookie banner.

## What the backend gives you

| Area | Details |
|---|---|
| Products | Variants (up to 3 options), images in Supabase Storage, tags, type, brand, SEO, draft/active/archived, barcode (GTIN), fragrance details (for her/him, concentration, scent family, top/heart/base notes) |
| Collections | Manual collections with drag-free ordering, image, visibility |
| Orders | Created automatically from paid Stripe sessions; fulfilment, tracking, timeline with staff comments, notes, cancel, refund (full or partial), archive |
| Customers | Auto-created at checkout, order history, spend, marketing consent, notes, tags |
| Discounts | Percentage, fixed amount, free shipping; minimum spend, usage limit, active dates |
| Settings | Store details, currency, flat/free shipping, Stripe Tax toggle, delivery countries, staff accounts |
| Inventory | Optional per variant; decremented on payment, restocked on refund/cancel |

## The data layer (`@/lib/commerce`)

Your storefront only ever calls these — they return plain, UI-friendly objects:

```ts
getProduct(handle)            getProducts({ query, sortKey, reverse })
getCollection(handle)         getCollectionProducts({ collection, sortKey, reverse })
getCollections()              getProductRecommendations(productId)
getCart()                     addToCart(lines)      updateCart(lines)
removeFromCart(lineIds)       setCartDiscount(code) getStoreSettings()
```

Cart mutations live in `src/components/store/cart-actions.ts`. **They return the updated cart and the
client adopts it** — never rely on a layout re-render after a server action, that is the classic
"item added but the cart looks empty" bug.

Checkout: `startCheckout()` (in `lib/commerce/checkout.ts`) re-validates prices, stock and the discount
server-side, freezes the cart into a `checkouts` row, and creates the Stripe session. The webhook turns
the paid session into an order — idempotently, so Stripe retries can't double-book.

### Custom line data

`addItem({ variantId, quantity, attributes })` accepts arbitrary `{ key, value }` attributes — an
uploaded photo URL, a delivery date, an engraving. They ride along to the order and show up on the
order page in /admin, with no schema change. Image uploads from customers can POST to `/api/upload`,
which stores the file in the `customer-uploads` bucket and returns its public URL.

## Security model

- Storefront reads use the **anon key**; RLS only exposes active products and published collections.
- Carts, orders and customers are never readable by the browser. The server reaches them with the
  **service-role key** (server-only, never `NEXT_PUBLIC_`).
- Admin pages and actions run as the signed-in staff user, and RLS re-checks `is_staff()` on every
  query — so a leaked page URL isn't enough to read or change anything.
- Team management is owner-only, enforced on the server (`addStaff` / `removeStaff` reject a manager)
  and again by RLS — hiding the buttons is not what protects it.
- Push devices are per-user rows: RLS lets a staff member see and delete only their own.
- `middleware.ts` protects `/admin` and refreshes the session cookie.
- Product descriptions written in the admin are sanitised before being stored.

## Rebranding checklist

- Brand copy, social links, return window and delivery estimates: `src/lib/site.ts`.
- `NEXT_PUBLIC_STORE_NAME` in `.env.local` and the store name in /admin → Settings.
- Storefront colours and fonts: the `@theme` block at the top of `src/app/globals.css`. The admin
  palette lives in the same file below it — leave that alone so every project's admin looks the same.
- `public/placeholder.svg` — the fallback product image. `public/art/*` — placeholder banner artwork.
- Currency and delivery countries: /admin → Settings.

## Known gaps (add per project if needed)

- No customer accounts or login on the storefront (guest checkout only).
- English only (a French version is needed to sell in Quebec).
- No product reviews.
- No gift cards, no automatic discounts (codes only). Converted prices are estimates; payment is in CAD.
- `/api/upload` is public and has no rate limit — add one before a launch that accepts uploads.
- Tracking updates are posted by hand; there is no automatic carrier-status sync.
- The /track lookup rate limit is per server instance; add a shared store (e.g. Upstash) at scale.
