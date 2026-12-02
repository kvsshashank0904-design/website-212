import fs from "node:fs/promises";
import path from "node:path";
import { PUBLIC_ROOT } from "@/lib/storage-core";

// Serves images stored by the local storage driver. Only *.webp files produced by
// the uploader are served, from inside ./storage/public — no path traversal.
export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  if (parts.length !== 2 || !parts.every((p) => /^[a-z0-9-]+(\.webp)?$/i.test(p)) || !parts[1].endsWith(".webp")) {
    return new Response("Not found", { status: 404 });
  }
  const file = path.join(PUBLIC_ROOT, parts[0], parts[1]);
  if (!file.startsWith(PUBLIC_ROOT + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable", // file names are unique per upload
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
