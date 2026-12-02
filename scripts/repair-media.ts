/* Regenerates missing local image files for seeded media from ./assets/originals.
 * Use after moving the app to a new server without copying ./storage, or if files were deleted.
 *   npm run media:repair
 * Only rows whose file is missing are touched; their URLs stay the same.
 * Photos uploaded later through the dashboard can't be rebuilt (no original on disk) — they are listed.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { PUBLIC_ROOT } from "../src/lib/storage-core";
import { CATEGORY_COVERS } from "../prisma/menu-data";

const db = new PrismaClient();
const ORIG = path.resolve("assets/originals");
type Entry = { file: string; kind: string; dish?: string; caption?: string };
const catalogue: Entry[] = JSON.parse(fs.readFileSync("assets/catalogue.json", "utf8"));

const GALLERY_FOOD: Record<string, string> = {
  "Masala dosa on banana leaf": "dishes/masala-dosa.jpg",
  "Egg donne biryani": "dishes/egg-donne-biryani.jpg",
  "BK's special thali": "dishes/veg-thali.jpg",
  "Idli with chutney": "dishes/idli.jpg",
  "Mumbai special pav bhaji": "dishes/pav-bhaji.jpg",
  "Special C momos": "dishes/momos-chilli-splash.jpg",
  "BK special girimit": "dishes/girmit.jpg",
  "Special ginger tea": "dishes/ginger-tea.jpg",
  "Mirchi bajji": "dishes/mirchi-bajji.jpg",
  Puri: "dishes/puri.jpg",
};

async function sourceFor(asset: { id: string; folder: string; alt: string | null }) {
  const item = await db.menuItem.findFirst({ where: { imageId: asset.id }, select: { slug: true } });
  if (item) return catalogue.find((c) => c.dish === item.slug)?.file;
  const cat = await db.menuCategory.findFirst({ where: { imageId: asset.id }, select: { slug: true } });
  if (cat) return CATEGORY_COVERS[cat.slug];
  if (await db.worker.findFirst({ where: { photoId: asset.id } })) return asset.alt?.includes("Basavaraj") ? "people/chef-basavaraj-portrait.jpg" : undefined;
  const g = await db.galleryImage.findFirst({ where: { mediaId: asset.id }, select: { caption: true } });
  if (g?.caption) return GALLERY_FOOD[g.caption] ?? catalogue.find((c) => c.kind === "premises" && c.caption === g.caption)?.file;
  return undefined;
}

async function main() {
  const assets = await db.mediaAsset.findMany({ where: { driver: "LOCAL" } });
  let fixed = 0;
  const lost: string[] = [];
  for (const a of assets) {
    const [folder, id] = a.key.split("/");
    const large = path.join(PUBLIC_ROOT, folder, `${id}.webp`);
    if (fs.existsSync(large)) continue;
    const rel = await sourceFor(a);
    if (!rel || !fs.existsSync(path.join(ORIG, rel))) {
      lost.push(`${a.key} (${a.alt ?? "no caption"})`);
      continue;
    }
    fs.mkdirSync(path.dirname(large), { recursive: true });
    const base = sharp(fs.readFileSync(path.join(ORIG, rel))).rotate();
    await base.clone().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(large);
    await base.clone().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 74 }).toFile(path.join(PUBLIC_ROOT, folder, `${id}-thumb.webp`));
    fixed++;
  }
  console.log(`Regenerated ${fixed} image(s).`);
  if (lost.length) console.log(`Could not rebuild ${lost.length} (no original on disk — re-upload in the dashboard):\n  ${lost.join("\n  ")}`);
}

main().finally(() => db.$disconnect());
