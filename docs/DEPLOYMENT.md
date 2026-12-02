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

## Option C — Vercel (recommended, simplest)

Vercel has no permanent disk and can't reach a database on your computer, so it needs a **hosted Postgres**. Images are then stored in that database automatically — no extra image service needed.

1. **Add a database:** Vercel → your project → **Storage** → **Create Database** → **Neon** (free tier is enough) → connect it to this project for **Production** (and Preview if you like). This adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` automatically.
2. **Add environment variables** (Project → Settings → Environment Variables):

   | Name | Value |
   |---|---|
   | `ADMIN_EMAIL` | the owner's sign-in email |
   | `ADMIN_PASSWORD` | a long password (10+ characters) |
   | `ADMIN_NAME` | e.g. `BK's Owner` |
   | `NEXT_PUBLIC_SITE_URL` | your site URL, e.g. `https://website-212.vercel.app` |
   | `GOOGLE_PLACES_API_KEY` | optional — live Google reviews |

3. **Redeploy** (Deployments → ⋯ → Redeploy). The build runs `npm run vercel-build`, which:
   - stops with a clear message if no database is connected (instead of a broken site),
   - applies the database migrations,
   - on the first deploy, fills the database with the real menu (205 dishes), photos, business details and the owner account — later deploys never overwrite the owner's edits,
   - builds the site.
4. Open `/admin` and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

Notes
- Forgot the owner password? Set `ADMIN_RESET_PASSWORD=true`, redeploy once, sign in, then remove the variable.
- Prefer Cloudinary for images? Add the `CLOUDINARY_*` variables (see SETUP.md) — uploads then go there automatically.
- Another Postgres host (Supabase, Railway…)? Set `DATABASE_URL` (pooled) and, if available, `DATABASE_URL_UNPOOLED` (direct; used for migrations).
- “The kitchen is a little busy” page on the live site = the site can't reach its database. Check the Storage connection and env vars, then redeploy; the build log explains what's missing.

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
