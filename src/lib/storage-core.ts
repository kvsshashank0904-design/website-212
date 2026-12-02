// Image storage drivers. No "server-only" import so the seed script can reuse it.
//  - local:      ./storage/public/<folder>/<id>.webp, served by /media/[...path]
//  - cloudinary: signed REST upload (no SDK needed)
//  - database:   bytes in the PublicFile table, served by the same /media route.
//                Default on Vercel (no persistent disk) unless Cloudinary is configured.
// Every upload is decoded and re-encoded with sharp: this validates that the file
// really is an image, strips EXIF/GPS metadata, and produces optimised WebP.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const LARGE_WIDTH = 1800;
const THUMB_WIDTH = 640;

export type StoredImage = {
  driver: "LOCAL" | "CLOUDINARY" | "DATABASE";
  key: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  bytes: number;
};

export const PUBLIC_ROOT = path.resolve(process.cwd(), "storage", "public");

type Driver = "LOCAL" | "CLOUDINARY" | "DATABASE";

/** Shares the app's Prisma client when it exists (see lib/db.ts); the seed script gets its own. */
export function storageDb(): PrismaClient {
  const g = globalThis as unknown as { prisma?: PrismaClient };
  g.prisma ??= new PrismaClient();
  return g.prisma;
}

function driver(): Driver {
  const hasCloudinary = !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
  const fallback = process.env.VERCEL ? (hasCloudinary ? "cloudinary" : "database") : "local";
  let d = (process.env.STORAGE_DRIVER || fallback).toLowerCase();
  // A disk-less host can never use local files.
  if (d === "local" && process.env.VERCEL) d = hasCloudinary ? "cloudinary" : "database";
  if (d === "database") return "DATABASE";
  if (d === "cloudinary") {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      throw new Error("STORAGE_DRIVER=cloudinary but CLOUDINARY_* variables are missing");
    }
    return "CLOUDINARY";
  }
  return "LOCAL";
}

const safeFolder = (f: string) => f.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "general";

/** Validate + optimise an uploaded image buffer and store it. Throws a user-readable Error on bad input. */
export async function storeImage(input: Buffer, folder: string): Promise<StoredImage> {
  if (input.byteLength === 0) throw new Error("The file is empty.");
  if (input.byteLength > MAX_IMAGE_BYTES) throw new Error("Image is larger than 8 MB.");
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(input, { limitInputPixels: 80_000_000 }).metadata();
  } catch {
    throw new Error("That file is not a supported image (use JPG, PNG, WebP or AVIF).");
  }
  if (!meta.format || !["jpeg", "png", "webp", "avif", "gif", "heif", "tiff"].includes(meta.format)) {
    throw new Error("Unsupported image format. Use JPG, PNG, WebP or AVIF.");
  }
  const base = sharp(input, { limitInputPixels: 80_000_000 }).rotate(); // honour EXIF orientation, then drop metadata
  const large = await base.clone().resize({ width: LARGE_WIDTH, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  const thumb = await base.clone().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();

  const id = `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;
  const f = safeFolder(folder);

  if (driver() === "CLOUDINARY") {
    const res = await cloudinaryUpload(large.data, `bks/${f}`, id);
    return {
      driver: "CLOUDINARY",
      key: res.public_id,
      url: res.secure_url,
      thumbUrl: res.secure_url.replace("/upload/", `/upload/w_${THUMB_WIDTH},q_auto,f_auto/`),
      width: large.info.width,
      height: large.info.height,
      bytes: large.data.byteLength,
    };
  }

  if (driver() === "DATABASE") {
    await storageDb().publicFile.createMany({
      data: [
        { key: `${f}/${id}`, mime: "image/webp", size: large.data.byteLength, data: new Uint8Array(large.data) },
        { key: `${f}/${id}-thumb`, mime: "image/webp", size: thumb.byteLength, data: new Uint8Array(thumb) },
      ],
    });
    return {
      driver: "DATABASE",
      key: `${f}/${id}`,
      url: `/media/${f}/${id}.webp`,
      thumbUrl: `/media/${f}/${id}-thumb.webp`,
      width: large.info.width,
      height: large.info.height,
      bytes: large.data.byteLength,
    };
  }

  const dir = path.join(PUBLIC_ROOT, f);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${id}.webp`), large.data);
  await fs.writeFile(path.join(dir, `${id}-thumb.webp`), thumb);
  return {
    driver: "LOCAL",
    key: `${f}/${id}`,
    url: `/media/${f}/${id}.webp`,
    thumbUrl: `/media/${f}/${id}-thumb.webp`,
    width: large.info.width,
    height: large.info.height,
    bytes: large.data.byteLength,
  };
}

export async function removeImage(asset: { driver: string; key: string }) {
  if (asset.driver === "CLOUDINARY") {
    await cloudinaryDestroy(asset.key).catch(() => {});
    return;
  }
  if (asset.driver === "DATABASE") {
    await storageDb().publicFile.deleteMany({ where: { key: { in: [asset.key, `${asset.key}-thumb`] } } });
    return;
  }
  const [folder, id] = asset.key.split("/");
  if (!folder || !id || /[^a-z0-9-]/i.test(folder + id)) return;
  await fs.rm(path.join(PUBLIC_ROOT, folder, `${id}.webp`), { force: true });
  await fs.rm(path.join(PUBLIC_ROOT, folder, `${id}-thumb.webp`), { force: true });
}

// ───────── Cloudinary (signed REST API) ─────────

function sign(params: Record<string, string>) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + process.env.CLOUDINARY_API_SECRET).digest("hex");
}

async function cloudinaryUpload(buf: Buffer, folder: string, publicId: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params = { folder, public_id: publicId, timestamp };
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(buf)], { type: "image/webp" }), `${publicId}.webp`);
  form.append("api_key", process.env.CLOUDINARY_API_KEY!);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("public_id", publicId);
  form.append("signature", sign(params));
  const r = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body: form });
  if (!r.ok) throw new Error(`Image upload failed (${r.status}).`);
  return (await r.json()) as { public_id: string; secure_url: string };
}

async function cloudinaryDestroy(publicId: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const form = new FormData();
  form.append("public_id", publicId);
  form.append("api_key", process.env.CLOUDINARY_API_KEY!);
  form.append("timestamp", timestamp);
  form.append("signature", sign({ public_id: publicId, timestamp }));
  await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/destroy`, { method: "POST", body: form });
}

// ───────── Private attachments (validated; stored in DB by caller) ─────────

export const MAX_PRIVATE_BYTES = 6 * 1024 * 1024;

export async function preparePrivateFile(input: Buffer, filename: string): Promise<{ data: Buffer; mime: string; filename: string }> {
  if (input.byteLength === 0) throw new Error("The file is empty.");
  if (input.byteLength > MAX_PRIVATE_BYTES) throw new Error("Attachment is larger than 6 MB.");
  const clean = filename.replace(/[^\w.\- ]/g, "").slice(0, 120) || "file";
  if (input.subarray(0, 5).toString("latin1") === "%PDF-") {
    return { data: input, mime: "application/pdf", filename: clean.endsWith(".pdf") ? clean : `${clean}.pdf` };
  }
  try {
    const data = await sharp(input, { limitInputPixels: 80_000_000 }).rotate().resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    return { data, mime: "image/webp", filename: clean.replace(/\.\w+$/, "") + ".webp" };
  } catch {
    throw new Error("Attachments must be an image or a PDF.");
  }
}
