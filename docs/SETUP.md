# Setup guide

## 1. Environment variables

Copy `.env.example` to `.env` (never commit `.env`).

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `NEXT_PUBLIC_SITE_URL` | ✅ (prod) | Public URL, e.g. `https://bkskitchen.in` (metadata, sitemap) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | first run | The seed creates this owner account; set `ADMIN_RESET_PASSWORD=true` to reset its password |
| `STORAGE_DRIVER` | – | `local` (default) or `cloudinary` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | if cloudinary | Image hosting |
| `GOOGLE_PLACES_API_KEY` | optional | Live Google reviews |
| `GOOGLE_MAPS_EMBED_API_KEY` | optional | Official Maps Embed API (a key-less embed is used otherwise) |

No secret is ever sent to the browser: only `NEXT_PUBLIC_SITE_URL` is public.

## 2. Database

**Local (Docker):** `npm run db:up` starts `postgres:16-alpine` on port **5433** (see `docker-compose.yml`; the credentials there are for local development only).

**Any PostgreSQL** (Neon, Supabase, RDS, a VPS): put its URL in `DATABASE_URL`, then:

```bash
npx prisma migrate deploy   # create/upgrade tables
npm run db:seed             # real business data + owner account
```

Migrations live in `prisma/migrations/`. Besides the tables they add database-level guards:
a bed can hold only one active/reserved resident (partial unique index), and prices/amounts/quantities have `CHECK` constraints.

The seed only inserts **real data** supplied by the owner (menu & prices from the Nov 2026 printed menu, photos, contact details, mess timings, PG facilities, FSSAI number). It creates **no** fake orders, expenses, attendance, or reviews. Inventory items are created with **zero stock** for the owner to count; mess plan prices and staff wages are left empty for the owner to set.

## 3. Owner & staff accounts

- The first owner account comes from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (≥10 characters) when you run `npm run db:seed`. Running the seed again keeps the existing password; run it with `ADMIN_RESET_PASSWORD=true` to reset a forgotten one.
- More accounts: **Dashboard → Settings → Accounts**.
  - **Owner** – everything.
  - **Staff** – orders, bookings, menu availability on/off, attendance, mess meal counts. No finances, staff records, settings or audit log.
- Customers register themselves on the website; they can never open the dashboard (checked on the server for every page, action, export and file).
- Owner/staff sessions last 12 hours, customer sessions 30 days. Changing a password or role signs that user out everywhere. Five wrong passwords for an email (or 25 from one IP) lock sign-in for 15 minutes.

## 4. Image storage

Every upload is decoded and re-encoded with sharp: non-images are rejected, EXIF/GPS metadata is stripped, and a 1800 px WebP plus a 640 px thumbnail are produced (max upload 8 MB).

| Driver | When to use | Notes |
|---|---|---|
| `local` (default on your own server) | VPS, Docker, Render/Railway **with a persistent disk** | Files go to `./storage/public` and are served from `/media/...` with long-term caching. **Back up `./storage`.** |
| `database` (default on Vercel) | Hosts without a disk — images are stored in PostgreSQL and served from `/media/...`; nothing extra to set up |  |
| `cloudinary` | Large photo libraries on serverless hosts | Create a free Cloudinary account → Dashboard → copy cloud name, API key, API secret into the env vars and set `STORAGE_DRIVER=cloudinary`. |

Private attachments (expense receipts, staff-note attachments) are stored **in the database**, never in public storage, and are served only to owner accounts via `/admin/files/<id>`.

If seeded photos go missing (e.g. moved server without copying `./storage`), run `npm run media:repair`.

## 5. Google Reviews

The site never invents reviews. Without configuration it shows a “Rate us on Google” card that links to the review QR link from the owner's thank-you card.

To show live reviews:

1. Google Cloud Console → create a project → enable **Places API (New)** → create an **API key**.
   Restrict it: *API restrictions* → Places API (New); *Application restrictions* → IP addresses of your server (the key is used server-side only).
2. Find the Place ID: <https://developers.google.com/maps/documentation/places/web-service/place-id> → search “BK's Kitchen Dharwad” → copy the ID (`ChIJ…`).
3. Set `GOOGLE_PLACES_API_KEY` on the server and paste the Place ID in **Dashboard → Google reviews**.

Reviews are fetched server-side and cached for 6 hours (Google returns up to 5 reviews). They're shown with author name/photo and a link to Google, as Google's terms require. Usage at this volume normally stays inside Google's monthly free credit — check current pricing in your Cloud console.

**Map:** works without a key (key-less embed). For the official Maps Embed API, enable “Maps Embed API”, restrict the key to your domain (HTTP referrer), and set `GOOGLE_MAPS_EMBED_API_KEY`. Set the exact Google Maps share link in **Settings → Contact & location** so “Get directions” opens your listing.
