"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { storeImage } from "@/lib/storage-core";
import { deleteMediaIfUnused, uploadImageFromForm } from "@/lib/media";

const refresh = () => {
  revalidatePath("/", "layout");
  revalidatePath("/admin/gallery");
};
const CATS = ["FOOD", "INTERIOR", "EXTERIOR", "EVENTS", "STAFF", "ATMOSPHERE"] as const;

export async function uploadGalleryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const category = z.enum(CATS).safeParse(form.get("category"));
  if (!category.success) return fail("Choose a category.");
  const files = form.getAll("files").filter((v): v is File => typeof v === "object" && v !== null && "arrayBuffer" in v && (v as File).size > 0);
  if (files.length === 0) return { ok: false, message: "Choose at least one photo.", errors: { files: "Choose photos" } };
  if (files.length > 20) return fail("Upload up to 20 photos at a time.");
  const max = await db.galleryImage.aggregate({ _max: { sortOrder: true } });
  let order = (max._max.sortOrder ?? 0) + 1;
  let done = 0;
  const errors: string[] = [];
  for (const file of files) {
    try {
      const stored = await storeImage(Buffer.from(await file.arrayBuffer()), "gallery");
      const caption = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120);
      const media = await db.mediaAsset.create({ data: { ...stored, folder: "gallery", alt: caption } });
      await db.galleryImage.create({ data: { mediaId: media.id, category: category.data, caption, sortOrder: order++ } });
      done++;
    } catch (e) {
      errors.push(`${file.name}: ${e instanceof Error ? e.message : "failed"}`);
    }
  }
  await audit(db, { userId: user.id, action: "create", entity: "GalleryImage", summary: `uploaded ${done} gallery photo${done === 1 ? "" : "s"}` });
  refresh();
  if (errors.length) return { ok: done > 0, message: `Uploaded ${done}. Skipped: ${errors.join("; ")}`, nonce: Date.now() };
  return ok(`Uploaded ${done} photo${done === 1 ? "" : "s"}.`);
}

const editSchema = z.object({
  id: f.id(),
  caption: f.optStr(160),
  category: z.enum(CATS),
  sortOrder: f.int(0, 100000, "Order"),
  isPublished: f.bool(),
  isHero: f.bool(),
});

export async function updateGalleryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(editSchema, form);
  if (parsed.error) return parsed.error;
  const { id, ...d } = parsed.data;
  const before = await db.galleryImage.findUnique({ where: { id } });
  if (!before) return fail("Photo not found.");
  let newMedia: string | null = null;
  try {
    newMedia = await uploadImageFromForm(form, "image", "gallery", d.caption ?? undefined);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Upload failed.");
  }
  await db.$transaction(async (tx) => {
    await tx.galleryImage.update({ where: { id }, data: { ...d, ...(newMedia ? { mediaId: newMedia } : {}) } });
    if (d.caption !== before.caption) await tx.mediaAsset.update({ where: { id: newMedia ?? before.mediaId }, data: { alt: d.caption } });
    await audit(tx, { userId: user.id, action: "update", entity: "GalleryImage", entityId: id, summary: `${newMedia ? "replaced" : "edited"} gallery photo${d.caption ? ` "${d.caption}"` : ""}` });
  });
  if (newMedia) await deleteMediaIfUnused(before.mediaId);
  refresh();
  return ok(newMedia ? "Photo replaced." : "Photo updated.");
}

export async function deleteGalleryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const g = await db.galleryImage.findUnique({ where: { id } });
  if (!g) return fail("Photo not found.");
  await db.$transaction(async (tx) => {
    await tx.galleryImage.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "GalleryImage", entityId: id, summary: `deleted gallery photo${g.caption ? ` "${g.caption}"` : ""}` });
  });
  await deleteMediaIfUnused(g.mediaId);
  refresh();
  return ok("Photo deleted.");
}
