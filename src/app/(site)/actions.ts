"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  clientIp,
  createSession,
  destroySession,
  dummyHash,
  getCurrentUser,
  hashPassword,
  isRateLimited,
  recordLoginAttempt,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import { f, fail, ok, parseForm, type ActionResult } from "@/lib/forms";
import { dateOnly, todayISO, addDays, toNum } from "@/lib/format";
import { getSettings } from "@/lib/settings";

const safeNext = (v: unknown, fallback: string) => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/admin") ? s : fallback;
};

// ───────── Auth ─────────

const registerSchema = z
  .object({
    name: f.str(80, "Name"),
    email: f.email(),
    phone: f.phone(),
    password: z.string().min(8, "Use at least 8 characters").max(128),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

export async function registerAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = parseForm(registerSchema, form);
  if (parsed.error) return parsed.error;
  const { name, email, phone, password } = parsed.data;
  const ip = await clientIp();
  if (await isRateLimited(email, ip)) return fail("Too many attempts. Please wait a few minutes.");
  const exists = await db.user.findUnique({ where: { email } });
  if (exists) return { ok: false, message: "An account with this email already exists.", errors: { email: "Already registered — try signing in" } };
  const user = await db.user.create({ data: { name, email, phone, passwordHash: await hashPassword(password), role: "CUSTOMER" } });
  await createSession(user.id, user.role);
  redirect(safeNext(form.get("next"), "/account"));
}

const loginSchema = z.object({ email: f.email(), password: z.string().min(1, "Enter your password").max(128) });

async function doLogin(form: FormData, adminArea: boolean): Promise<ActionResult> {
  const parsed = parseForm(loginSchema, form);
  if (parsed.error) return parsed.error;
  const { email, password } = parsed.data;
  const ip = await clientIp();
  if (await isRateLimited(email, ip)) return fail("Too many failed attempts. Please wait 15 minutes and try again.");
  const user = await db.user.findUnique({ where: { email } });
  // Always run bcrypt to keep response time similar whether or not the email exists.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !valid || !user.isActive) {
    await recordLoginAttempt(email, ip, false);
    return fail("Email or password is incorrect.");
  }
  if (adminArea && user.role === "CUSTOMER") {
    await recordLoginAttempt(email, ip, false);
    return fail("This account doesn't have access to the dashboard.");
  }
  await recordLoginAttempt(email, ip, true);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id, user.role);
  if (adminArea) redirect("/admin");
  redirect(safeNext(form.get("next"), user.role === "CUSTOMER" ? "/account" : "/admin"));
}

export async function loginAction(_: ActionResult, form: FormData) {
  return doLogin(form, false);
}
export async function adminLoginAction(_: ActionResult, form: FormData) {
  return doLogin(form, true);
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

const profileSchema = z.object({ name: f.str(80, "Name"), phone: f.phone(), address: f.optStr(300) });
export async function updateProfileAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseForm(profileSchema, form);
  if (parsed.error) return parsed.error;
  await db.user.update({ where: { id: user.id }, data: parsed.data });
  revalidatePath("/account");
  return ok("Profile saved.");
}

const passwordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), password: z.string().min(8, "Use at least 8 characters").max(128), confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });
export async function changePasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseForm(passwordSchema, form);
  if (parsed.error) return parsed.error;
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(parsed.data.current, row.passwordHash))) return { ok: false, message: "Current password is incorrect.", errors: { current: "Incorrect password" } };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  // Sign out other devices
  await db.session.deleteMany({ where: { userId: user.id } });
  await createSession(user.id, user.role);
  return ok("Password changed. Other devices were signed out.");
}

// ───────── Orders ─────────

const orderSchema = z.object({
  cart: z.string().max(10_000),
  type: z.enum(["TAKEAWAY", "DELIVERY", "DINE_IN"]),
  customerName: f.str(80, "Name"),
  customerPhone: f.phone(),
  deliveryAddress: f.optStr(300),
  notes: f.optStr(500),
});
const cartSchema = z.array(z.object({ id: z.string().max(40), qty: z.number().int().min(1).max(50) })).min(1, "Your cart is empty").max(60);

export async function placeOrderAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in to place an order.");
  const settings = await getSettings();
  if (!settings.orderingEnabled) return fail("Online ordering is paused right now. Please call us to order.");

  const parsed = parseForm(orderSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  if (d.type === "DELIVERY" && !d.deliveryAddress) return { ok: false, message: "Add a delivery address.", errors: { deliveryAddress: "Required for delivery" } };

  let lines: z.infer<typeof cartSchema>;
  try {
    lines = cartSchema.parse(JSON.parse(d.cart));
  } catch {
    return fail("Your cart couldn't be read. Please refresh and try again.");
  }

  // Price and availability always come from the database, never from the browser.
  const merged = new Map<string, number>();
  for (const l of lines) merged.set(l.id, Math.min(50, (merged.get(l.id) ?? 0) + l.qty));
  const dishes = await db.menuItem.findMany({ where: { id: { in: [...merged.keys()] } }, include: { category: { select: { isActive: true } } } });
  const unavailable = dishes.filter((x) => x.availability !== "AVAILABLE" || !x.category.isActive).map((x) => x.name);
  if (dishes.length !== merged.size) return fail("Some items in your cart are no longer on the menu. Please review your cart.");
  if (unavailable.length) return fail(`Sorry — ${unavailable.join(", ")} ${unavailable.length > 1 ? "are" : "is"} not available right now. Please remove ${unavailable.length > 1 ? "them" : "it"} from your cart.`);

  const items = dishes.map((x) => {
    const qty = merged.get(x.id)!;
    const unit = toNum(x.price);
    return { menuItemId: x.id, name: x.name, unitPrice: unit, quantity: qty, lineTotal: unit * qty };
  });
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);

  // Light abuse protection: at most 5 open online orders per customer.
  const open = await db.order.count({ where: { customerId: user.id, status: { in: ["PENDING", "CONFIRMED", "PREPARING", "READY"] } } });
  if (open >= 5) return fail("You already have several orders in progress. Please wait for them to complete.");

  const order = await db.order.create({
    data: {
      customerId: user.id,
      customerName: d.customerName,
      customerPhone: d.customerPhone,
      deliveryAddress: d.type === "DELIVERY" ? d.deliveryAddress : null,
      type: d.type,
      source: "ONLINE",
      notes: d.notes,
      subtotal,
      total: subtotal,
      items: { create: items },
      statusEvents: { create: { status: "PENDING", note: "Placed online", byUserId: user.id } },
    },
  });
  revalidatePath("/admin/orders");
  redirect(`/account/orders/${order.id}?placed=1`);
}

export async function cancelMyOrderAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  const order = await db.order.findFirst({ where: { id, customerId: user.id } });
  if (!order) return fail("Order not found.");
  if (order.status !== "PENDING") return fail("This order is already being prepared. Please call us to change it.");
  await db.order.update({
    where: { id },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Cancelled by customer", statusEvents: { create: { status: "CANCELLED", note: "Cancelled by customer", byUserId: user.id } } },
  });
  revalidatePath(`/account/orders/${id}`);
  return ok("Order cancelled.");
}

// ───────── Bookings ─────────

const bookingSchema = z.object({
  name: f.str(80, "Name"),
  phone: f.phone(),
  email: f.optEmail(),
  date: f.date(),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time"),
  partySize: f.int(1, 60, "Guests"),
  occasion: f.optStr(80),
  notes: f.optStr(500),
  website: z.string().max(0).optional(), // honeypot
});

export async function createBookingAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const settings = await getSettings();
  if (!settings.bookingEnabled) return fail("Table reservations are paused right now — please call us.");
  const parsed = parseForm(bookingSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const today = todayISO();
  if (d.date < today) return { ok: false, message: "Pick a date from today onwards.", errors: { date: "Date has passed" } };
  if (d.date > addDays(today, 60)) return { ok: false, message: "We take bookings up to 60 days ahead.", errors: { date: "Too far ahead" } };
  const user = await getCurrentUser();
  const recent = await db.booking.count({ where: { phone: d.phone, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
  if (recent >= 3) return fail("You've sent several requests recently — we'll call you to confirm.");
  await db.booking.create({
    data: { userId: user?.id ?? null, name: d.name, phone: d.phone, email: d.email, date: dateOnly(d.date), time: d.time, partySize: d.partySize, occasion: d.occasion, notes: d.notes },
  });
  revalidatePath("/admin/bookings");
  return ok("Request received! We'll call or WhatsApp you to confirm your table.");
}

export async function cancelMyBookingAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  const b = await db.booking.findFirst({ where: { id, userId: user.id } });
  if (!b) return fail("Booking not found.");
  if (!["PENDING", "CONFIRMED"].includes(b.status)) return fail("This booking can't be cancelled.");
  await db.booking.update({ where: { id }, data: { status: "CANCELLED" } });
  revalidatePath("/account");
  return ok("Booking cancelled.");
}

// ───────── Contact / enquiries ─────────

const contactSchema = z.object({
  type: z.enum(["GENERAL", "CATERING", "MESS", "PG"]).default("GENERAL"),
  name: f.str(80, "Name"),
  phone: f.phone(),
  email: f.optEmail(),
  message: f.str(1500, "Message"),
  website: z.string().max(0).optional(), // honeypot
});

export async function contactAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = parseForm(contactSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const recent = await db.contactMessage.count({ where: { phone: d.phone, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
  if (recent >= 3) return ok("Thanks — we already have your message and will reply soon.");
  await db.contactMessage.create({ data: { type: d.type, name: d.name, phone: d.phone, email: d.email, message: d.message } });
  revalidatePath("/admin/messages");
  return ok("Thank you! We'll get back to you soon.");
}
