# Deployment

The app is a standard Next.js Node server plus PostgreSQL. Pick one option.

## Option A — VPS or any Docker host (simplest, cheapest; `local` image storage)

1. Server with Node 20+ and PostgreSQL (or run `docker compose up -d` for Postgres — change the password in `docker-compose.yml` first and don't expose port 5433 publicly).
2. ```bash
   git clone <repo> bks && cd bks
   npm ci
   cp .env.example .env   # fill DATABASE_URL, NEXT_PUBLIC_SITE_URL, ADMIN_*, keys
   npx prisma migrate deploy
   npm run db:seed
   npm run build
   npm start              # port 3000 — keep it running with pm2 or systemd
   ```
3. Put **nginx/Caddy** in front with HTTPS (Let's Encrypt), proxy to `localhost:3000`, and set `client_max_body_size 12m;` so photo uploads fit.
4. Back up nightly: `pg_dump` of the database **and** the `./storage` folder.

## Option B — Render / Railway / Fly.io

- Create a PostgreSQL instance; set `DATABASE_URL`.
- Build: `npm ci && npx prisma migrate deploy && npm run build` · Start: `npm start`.
- Either attach a **persistent disk** mounted at `/app/storage` (keep `STORAGE_DRIVER=local`), or use `STORAGE_DRIVER=cloudinary`.
- Run `npm run db:seed` once from a shell.

## Option C — Vercel + Neon (or Supabase Postgres) + Cloudinary

- Serverless has no persistent disk → **must** use `STORAGE_DRIVER=cloudinary`.
- Neon/Supabase: use the **pooled** connection string for `DATABASE_URL`.
- Run migrations from your machine against the production URL: `DATABASE_URL=... npx prisma migrate deploy`, then `npm run db:seed` once.
- Seeded images: the seed uploads them to Cloudinary when `STORAGE_DRIVER=cloudinary` is set while seeding.

## After deploying

- Sign in at `/admin`, change the owner password (Settings → Accounts), add staff accounts.
- Settings → Contact & location: paste the exact Google Maps share link.
- Settings → Hours & service, Website text: review everything.
- Enter real stock counts, mess plan prices, staff wages, PG rooms.
- Submit `https://<domain>/sitemap.xml` in Google Search Console.

## Updating

```bash
git pull && npm ci && npx prisma migrate deploy && npm run build && pm2 restart bks
```
