"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { ok, type ActionResult } from "@/lib/forms";

export async function markNotificationsReadAction(): Promise<ActionResult> {
  const user = await requireStaff();
  await db.notification.updateMany({ where: { readAt: null, ...(user.role === "ADMIN" ? {} : { adminOnly: false }) }, data: { readAt: new Date() } });
  revalidatePath("/admin", "layout");
  return ok("All caught up.");
}
