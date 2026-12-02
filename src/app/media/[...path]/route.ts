import fs from "node:fs/promises";
import path from "node:path";
import { PUBLIC_ROOT } from "@/lib/storage-core";
import { db } from "@/lib/db";

// Serves website images: from ./storage/public (local driver) or, if not on disk,
// from the PublicFile table (database driver, used on Vercel). Only *.webp files
// produced by the uploader are served — no path traversal.
const headers = {
  "Content-Type": "image/webp",
  "Cache-Control": "public, max-age=31536000, immutable", // names are unique per upload
  "X-Content-Type-Options": "nosniff",
};

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  if (parts.length !== 2 || !parts.every((p) => /^[a-z0-9-]+(\.webp)?$/i.test(p)) || !parts[1].endsWith(".webp")) {
    return new Response("Not found", { status: 404 });
  }
  const file = path.join(PUBLIC_ROOT, parts[0], parts[1]);
  if (!file.startsWith(PUBLIC_ROOT + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(file);
    return new Response(new Uint8Array(data), { headers });
  } catch {
    // not on disk — try the database
  }
  try {
    const row = await db.publicFile.findUnique({ where: { key: `${parts[0]}/${parts[1].replace(/\.webp$/, "")}` } });
    if (row) return new Response(new Uint8Array(row.data), { headers: { ...headers, "Content-Type": row.mime } });
  } catch {
    // database unavailable
  }
  return new Response("Not found", { status: 404 });
}
