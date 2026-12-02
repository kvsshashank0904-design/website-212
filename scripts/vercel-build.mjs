// Build command used on Vercel (npm runs "vercel-build" instead of "build" there).
//  1. checks a real (non-localhost) database is connected
//  2. applies Prisma migrations (over the direct / unpooled connection when available)
//  3. seeds the real menu, photos, business info and owner account — only fills empty
//     tables, never overwrites what the owner has edited
//  4. builds Next.js
import { spawnSync } from "node:child_process";

const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};
const run = (cmd, env = {}) => {
  console.log(`\n▶ ${cmd}`);
  const r = spawnSync(cmd, { stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (r.status !== 0) fail(`"${cmd}" failed (exit ${r.status}).`);
};

const url = process.env.DATABASE_URL;
if (!url) {
  fail(
    "DATABASE_URL is not set.\n" +
      "  In Vercel: Project → Storage → Create Database → Neon (Postgres) → Connect to this project,\n" +
      "  (it adds DATABASE_URL automatically), then Redeploy.\n" +
      "  Using another Postgres host? Add DATABASE_URL in Project → Settings → Environment Variables.",
  );
}
if (/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  fail("DATABASE_URL points to localhost — Vercel can't reach your computer. Use a hosted Postgres (e.g. Neon) URL.");
}

const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DIRECT_URL || url;
run("npx prisma migrate deploy", { DATABASE_URL: direct });

if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  console.warn(
    "\n⚠ ADMIN_EMAIL / ADMIN_PASSWORD are not set in Vercel — no owner account will be created, so you can't sign in to /admin.\n" +
      "  Add them in Project → Settings → Environment Variables and redeploy.",
  );
}
if (process.env.SKIP_SEED !== "true") run("npx tsx prisma/seed.ts", { DATABASE_URL: direct });

run("npx next build");
