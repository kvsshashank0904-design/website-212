import "server-only";
import { db } from "./db";
import { storeImage, removeImage, preparePrivateFile } from "./storage-core";

function isFile(v: unknown): v is File {
  return typeof v === "object" && v !== null && "arrayBuffer" in v && "size" in v;
}

/** Store an uploaded image from a form field. Returns the MediaAsset id, or null if no file was chosen. */
export async function uploadImageFromForm(form: FormData, field: string, folder: string, alt?: string) {
  const file = form.get(field);
  if (!isFile(file) || file.size === 0) return null;
  const stored = await storeImage(Buffer.from(await file.arrayBuffer()), folder);
  const asset = await db.mediaAsset.create({ data: { ...stored, alt: alt?.slice(0, 200) ?? null, folder } });
  return asset.id;
}

/** Delete a media asset (file + row) if nothing references it anymore. */
export async function deleteMediaIfUnused(id: string | null | undefined) {
  if (!id) return;
  const asset = await db.mediaAsset.findUnique({
    where: { id },
    include: { _count: { select: { menuItems: true, categories: true, galleryImages: true, workers: true } } },
  });
  if (!asset) return;
  const c = asset._count;
  if (c.menuItems + c.categories + c.galleryImages + c.workers > 0) return;
  await removeImage(asset);
  await db.mediaAsset.delete({ where: { id } });
}

export async function uploadPrivateFromForm(form: FormData, field: string) {
  const file = form.get(field);
  if (!isFile(file) || file.size === 0) return null;
  const prepared = await preparePrivateFile(Buffer.from(await file.arrayBuffer()), file.name || "attachment");
  const row = await db.privateFile.create({
    data: { filename: prepared.filename, mime: prepared.mime, size: prepared.data.byteLength, data: new Uint8Array(prepared.data) },
  });
  return row.id;
}
