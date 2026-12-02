"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { audit, diff } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { slugify, toNum } from "@/lib/format";
import { deleteMediaIfUnused, uploadImageFromForm } from "@/lib/media";

function refresh() {
  revalidatePath("/", "layout"); // public pages show availability/prices immediately
  revalidatePath("/admin/menu");
}

const availSchema = z.object({ id: f.id(), availability: z.enum(["AVAILABLE", "OUT_OF_STOCK", "UNAVAILABLE"]) });

export async function setAvailabilityAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("menu.availability");
  const parsed = parseForm(availSchema, form);
  if (parsed.error) return parsed.error;
  const { id, availability } = parsed.data;
  const before = await db.menuItem.findUnique({ where: { id } });
  if (!before) return fail("Dish not found.");
  if (before.availability === availability) return ok("No change.");
  await db.$transaction(async (tx) => {
    await tx.menuItem.update({ where: { id }, data: { availability } });
    await audit(tx, { userId: user.id, action: "update", entity: "MenuItem", entityId: id, summary: `set ${before.name} to ${availability.replace(/_/g, " ").toLowerCase()}`, before: { availability: before.availability }, after: { availability } });
  });
  refresh();
  return ok(`${before.name}: ${availability === "AVAILABLE" ? "available" : availability === "OUT_OF_STOCK" ? "out of stock" : "temporarily unavailable"}`);
}

const itemSchema = z.object({
  id: f.optId(),
  name: f.str(120, "Name"),
  categoryId: f.id(),
  price: f.money("Price"),
  diet: z.enum(["VEG", "EGG", "NON_VEG"]),
  description: f.optStr(400),
  tags: f.list(6),
  sortOrder: f.optInt(0, 10000),
  isFeatured: f.bool(),
  availability: z.enum(["AVAILABLE", "OUT_OF_STOCK", "UNAVAILABLE"]),
  removeImage: f.bool(),
});

export async function saveMenuItemAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(itemSchema, form);
  if (parsed.error) return parsed.error;
  const { id, removeImage, sortOrder, ...d } = parsed.data;

  let newImageId: string | null = null;
  try {
    newImageId = await uploadImageFromForm(form, "image", "menu", d.name);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Image upload failed.", errors: { image: e instanceof Error ? e.message : "Upload failed" } };
  }

  if (id) {
    const before = await db.menuItem.findUnique({ where: { id } });
    if (!before) return fail("Dish not found.");
    const data = { ...d, sortOrder: sortOrder ?? before.sortOrder, ...(newImageId ? { imageId: newImageId } : removeImage ? { imageId: null } : {}) };
    const changes = diff({ ...before, price: toNum(before.price) } as Record<string, unknown>, data as Record<string, unknown>);
    await db.$transaction(async (tx) => {
      await tx.menuItem.update({ where: { id }, data });
      if (changes.changed) {
        const priceNote = "price" in changes.after ? ` (price ₹${toNum(before.price)} → ₹${d.price})` : "";
        await audit(tx, { userId: user.id, action: "update", entity: "MenuItem", entityId: id, summary: `edited ${d.name}${priceNote}`, before: changes.before, after: changes.after });
      }
    });
    if ((newImageId || removeImage) && before.imageId) await deleteMediaIfUnused(before.imageId);
    refresh();
    return ok(`${d.name} saved.`);
  }

  let slug = slugify(d.name) || `dish-${Date.now()}`;
  if (await db.menuItem.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36)}`;
  const created = await db.$transaction(async (tx) => {
    const max = await tx.menuItem.aggregate({ where: { categoryId: d.categoryId }, _max: { sortOrder: true } });
    const item = await tx.menuItem.create({ data: { ...d, slug, sortOrder: sortOrder ?? (max._max.sortOrder ?? -1) + 1, imageId: newImageId } });
    await audit(tx, { userId: user.id, action: "create", entity: "MenuItem", entityId: item.id, summary: `added ${d.name} at ₹${d.price}`, after: { ...d } });
    return item;
  });
  refresh();
  return ok(`${created.name} added to the menu.`);
}

export async function deleteMenuItemAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const item = await db.menuItem.findUnique({ where: { id } });
  if (!item) return fail("Dish not found.");
  await db.$transaction(async (tx) => {
    await tx.menuItem.delete({ where: { id } }); // past orders keep their name/price snapshot
    await audit(tx, { userId: user.id, action: "delete", entity: "MenuItem", entityId: id, summary: `deleted ${item.name}`, before: { name: item.name, price: toNum(item.price) } });
  });
  await deleteMediaIfUnused(item.imageId);
  refresh();
  return ok(`${item.name} deleted. Past orders still show it.`);
}

// ───────── Categories ─────────

const catSchema = z.object({
  id: f.optId(),
  name: f.str(60, "Name"),
  group: f.optStr(40),
  description: f.optStr(300),
  sortOrder: f.optInt(0, 1000),
  isActive: f.bool(),
  removeImage: f.bool(),
});

export async function saveCategoryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(catSchema, form);
  if (parsed.error) return parsed.error;
  const { id, removeImage, sortOrder, ...d } = parsed.data;
  const clash = await db.menuCategory.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { ok: false, message: "A category with that name exists.", errors: { name: "Already exists" } };
  let imageId: string | null = null;
  try {
    imageId = await uploadImageFromForm(form, "image", "menu", d.name);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Image upload failed.");
  }
  if (id) {
    const before = await db.menuCategory.findUniqueOrThrow({ where: { id } });
    await db.$transaction(async (tx) => {
      await tx.menuCategory.update({ where: { id }, data: { ...d, sortOrder: sortOrder ?? before.sortOrder, ...(imageId ? { imageId } : removeImage ? { imageId: null } : {}) } });
      await audit(tx, { userId: user.id, action: "update", entity: "MenuCategory", entityId: id, summary: `edited category ${d.name}`, before: { name: before.name, isActive: before.isActive }, after: d });
    });
    if ((imageId || removeImage) && before.imageId) await deleteMediaIfUnused(before.imageId);
  } else {
    let slug = slugify(d.name);
    if (await db.menuCategory.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36)}`;
    const max = await db.menuCategory.aggregate({ _max: { sortOrder: true } });
    await db.$transaction(async (tx) => {
      const c = await tx.menuCategory.create({ data: { ...d, slug, sortOrder: sortOrder ?? (max._max.sortOrder ?? -1) + 1, imageId } });
      await audit(tx, { userId: user.id, action: "create", entity: "MenuCategory", entityId: c.id, summary: `added category ${d.name}` });
    });
  }
  refresh();
  return ok("Category saved.");
}

export async function deleteCategoryAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const cat = await db.menuCategory.findUnique({ where: { id }, include: { _count: { select: { items: true } } } });
  if (!cat) return fail("Category not found.");
  if (cat._count.items > 0) return fail(`Move or delete the ${cat._count.items} dishes in ${cat.name} first.`);
  await db.$transaction(async (tx) => {
    await tx.menuCategory.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "MenuCategory", entityId: id, summary: `deleted category ${cat.name}` });
  });
  await deleteMediaIfUnused(cat.imageId);
  refresh();
  return ok("Category deleted.");
}

// ───────── Recipes (ingredient usage per portion) ─────────

const recipeSchema = z.object({ menuItemId: f.id(), inventoryItemId: f.id(), quantity: f.qty("Quantity") });

export async function addRecipeLineAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = parseForm(recipeSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.quantity <= 0) return { ok: false, message: "Quantity must be more than 0.", errors: { quantity: "Must be more than 0" } };
  await db.$transaction(async (tx) => {
    await tx.recipeLine.upsert({ where: { menuItemId_inventoryItemId: { menuItemId: d.menuItemId, inventoryItemId: d.inventoryItemId } }, update: { quantity: d.quantity }, create: d });
    await audit(tx, { userId: user.id, action: "update", entity: "Recipe", entityId: d.menuItemId, summary: "updated a recipe", after: d });
  });
  revalidatePath("/admin/menu");
  return ok("Ingredient saved to recipe.");
}

export async function removeRecipeLineAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  await db.recipeLine.delete({ where: { id } }).catch(() => null);
  revalidatePath("/admin/menu");
  return ok("Ingredient removed.");
}
