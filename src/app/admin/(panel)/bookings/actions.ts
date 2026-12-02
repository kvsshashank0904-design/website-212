"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";

const schema = z.object({ id: f.id(), status: z.enum(["PENDING", "CONFIRMED", "REJECTED", "CANCELLED", "COMPLETED"]), adminNote: f.optStr(300) });

export async function setBookingStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requirePermission("bookings");
  const parsed = parseForm(schema, form);
  if (parsed.error) return parsed.error;
  const { id, status, adminNote } = parsed.data;
  const b = await db.booking.findUnique({ where: { id } });
  if (!b) return fail("Booking not found.");
  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id }, data: { status, ...(adminNote !== null ? { adminNote } : {}) } });
    await audit(tx, { userId: user.id, action: "status", entity: "Booking", entityId: id, summary: `marked ${b.name}'s booking ${status.toLowerCase()}`, before: { status: b.status }, after: { status } });
  });
  revalidatePath("/admin/bookings");
  revalidatePath("/account");
  return ok(`Booking ${status.toLowerCase()}.`);
}

export async function markMessageAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const read = form.get("read") === "1";
  await db.contactMessage.update({ where: { id }, data: { isRead: read } }).catch(() => null);
  revalidatePath("/admin/messages");
  return ok(read ? "Marked as handled." : "Marked as new.");
}

export async function deleteMessageAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const m = await db.contactMessage.findUnique({ where: { id } });
  if (!m) return fail("Message not found.");
  await db.$transaction(async (tx) => {
    await tx.contactMessage.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "delete", entity: "ContactMessage", entityId: id, summary: `deleted a message from ${m.name}` });
  });
  revalidatePath("/admin/messages");
  return ok("Message deleted.");
}
