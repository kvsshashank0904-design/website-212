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
import { dateOnly, todayISO, addDays, toNum, isoDate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { computeTotals } from "@/lib/pricing";
import { emailOwnerLater, notify } from "@/lib/notify";
import { transitionOrder } from "@/lib/orders";
import { isLimited } from "@/lib/rate-limit";
import { createSubscription, describe, uniqueCode } from "@/lib/mess";
import { uploadPrivateFromForm } from "@/lib/media";

const daysAgoDate = (n: number) => new Date(Date.now() - n * 86400_000);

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
  const t = computeTotals(items.reduce((s, i) => s + i.lineTotal, 0), 0, toNum(settings.taxPercent), settings.taxInclusive);

  // Light abuse protection: at most 5 open online orders per customer.
  const open = await db.order.count({ where: { customerId: user.id, status: { in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } } });
  if (open >= 5) return fail("You already have several orders in progress. Please wait for them to complete.");

  const order = await db.$transaction(async (tx) => {
    const o = await tx.order.create({
      data: {
        customerId: user.id,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        deliveryAddress: d.type === "DELIVERY" ? d.deliveryAddress : null,
        type: d.type,
        source: "ONLINE",
        notes: d.notes,
        subtotal: t.subtotal,
        taxPercent: t.taxPercent,
        taxAmount: t.taxAmount,
        taxInclusive: t.inclusive,
        total: t.total,
        items: { create: items },
        statusEvents: { create: { status: "PENDING", note: "Placed online", byUserId: user.id } },
      },
    });
    await notify(tx, { kind: "order.new", title: `New online order #${o.number} · ₹${t.total}`, body: `${d.customerName} · ${items.length} item${items.length > 1 ? "s" : ""} · ${d.type.toLowerCase().replace("_", "-")}`, href: `/admin/orders/${o.id}`, adminOnly: false });
    return o;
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
  const s = await getSettings();
  try {
    await db.$transaction((tx) => transitionOrder(tx, { orderId: id, to: "CANCELLED", userId: user.id, note: "Cancelled by customer", stage: s.stockDeductStage, restock: true }));
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't cancel the order.");
  }
  revalidatePath("/admin/orders");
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
  await notify(db, { kind: "booking.new", title: `Table request: ${d.partySize} guests on ${d.date} at ${d.time}`, body: d.name, href: "/admin/bookings?tab=pending", adminOnly: false });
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
  await notify(db, { kind: "contact.message", title: `New ${d.type === "GENERAL" ? "message" : d.type.toLowerCase() + " enquiry"} from ${d.name}`, body: d.message.slice(0, 140), href: "/admin/messages" });
  revalidatePath("/admin/messages");
  return ok("Thank you! We'll get back to you soon.");
}

// ───────── Mess subscription (public) — separate from PG admission ─────────

const messJoinSchema = z.object({
  planId: f.id(),
  startDate: f.date("Start date"),
  name: f.str(80, "Name"),
  phone: f.phone(),
  email: f.optEmail(),
  notes: f.optStr(300),
  terms: z.literal("on", { error: "Please accept the terms" }),
});

/**
 * Creates a PENDING subscription. Nothing is marked paid here: the customer pays at the
 * counter / by UPI and staff record it, which also confirms the subscription.
 */
export async function messJoinAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = parseForm(messJoinSchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const ip = await clientIp();
  if (await isLimited(`mess-join:${ip}`, 5, 60)) return fail("Too many registrations from this connection. Please call us instead.");
  const today = todayISO();
  if (d.startDate < today) return { ok: false, message: "Start date can't be in the past.", errors: { startDate: "Pick today or later" } };
  if (d.startDate > addDays(today, 60)) return { ok: false, message: "Pick a start date within the next 60 days.", errors: { startDate: "Too far ahead" } };
  const plan = await db.messPlan.findFirst({ where: { id: d.planId, isActive: true, isPublic: true } });
  if (!plan) return { ok: false, message: "That plan isn't available. Please choose another.", errors: { planId: "Unavailable" } };
  if (plan.price === null) return fail("This plan's price is confirmed at the counter — please call or WhatsApp us to join.");
  const existingPending = await db.messSubscription.count({ where: { status: "PENDING", member: { phone: d.phone }, createdAt: { gte: daysAgoDate(2) } } });
  if (existingPending >= 2) return fail("We already have your registration — we'll contact you shortly.");
  const user = await getCurrentUser();
  const sub = await db.$transaction(async (tx) => {
    const member =
      (await tx.messMember.findFirst({ where: { phone: d.phone, name: { equals: d.name, mode: "insensitive" } }, orderBy: { createdAt: "desc" } })) ??
      (await tx.messMember.create({ data: { name: d.name, phone: d.phone, email: d.email, planId: plan.id, monthlyFee: plan.price!, joinedOn: dateOnly(d.startDate), status: "PAUSED", notes: "Registered online" } }));
    const s = await createSubscription(tx, { memberId: member.id, planId: plan.id, planName: plan.name, durationDays: plan.durationDays, startDate: d.startDate, totalFee: toNum(plan.price), status: "PENDING", source: "ONLINE", notes: d.notes });
    await notify(tx, { kind: "mess.registration", title: `Mess registration ${s.code}: ${d.name}`, body: `${plan.name} from ${d.startDate} · ₹${toNum(plan.price)}${user ? " · signed-in customer" : ""}`, href: `/admin/mess/subscriptions/${s.id}` });
    return s;
  });
  revalidatePath("/admin/mess", "layout");
  emailOwnerLater(`Mess registration ${sub.code}: ${d.name}`, `${d.name} registered for ${plan.name} from ${d.startDate} (₹${toNum(plan.price)}). Payment pending. Review it in the dashboard → Mess management.`);
  return {
    ok: true,
    nonce: Date.now(),
    message: "Registration received.",
    data: { code: sub.code, plan: plan.name, start: d.startDate, end: isoDate(sub.endDate), fee: toNum(plan.price) },
  };
}

const messCheckSchema = z.object({ phone: f.phone(), code: z.string().trim().toUpperCase().regex(/^MS-[A-Z0-9]{8}$/, "Enter the MS- reference from your confirmation") });

/** Lets a customer check their own plan. Needs phone + reference; rate-limited per IP. */
export async function messStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = parseForm(messCheckSchema, form);
  if (parsed.error) return parsed.error;
  const ip = await clientIp();
  if (await isLimited(`mess-check:${ip}`, 10, 15)) return fail("Too many attempts. Please wait 15 minutes.");
  const sub = await db.messSubscription.findUnique({ where: { code: parsed.data.code }, include: { member: { select: { phone: true, name: true } }, payments: { select: { type: true, amount: true } } } });
  if (!sub || sub.member.phone.replace(/\D/g, "").slice(-10) !== parsed.data.phone.replace(/\D/g, "").slice(-10)) return fail("No plan found for that mobile number and reference.");
  const x = describe(sub);
  return {
    ok: true,
    nonce: Date.now(),
    message: "Found your plan.",
    data: { name: sub.member.name.split(" ")[0], plan: sub.planName, start: x.start, end: x.end, status: x.effective, pending: x.pending, daysLeft: x.daysLeft },
  };
}

// ───────── PG admission application (public) — separate from the mess ─────────

const pgApplySchema = z.object({
  fullName: f.str(80, "Full name"),
  phone: f.phone(),
  email: f.optEmail(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"], { error: "Choose one" }),
  dateOfBirth: f.optDate(),
  bloodGroup: z.preprocess((v) => (v === "" ? null : v), z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).nullable()),
  guardianName: f.str(80, "Parent / guardian name"),
  guardianPhone: f.phone("Parent / guardian mobile"),
  permanentAddress: f.str(500, "Permanent address"),
  course: f.optStr(120),
  institution: f.optStr(120),
  roomPreference: f.optStr(60),
  preferredMoveIn: f.optDate(),
  emergencyContact: f.optStr(120),
  terms: z.literal("on", { error: "Please accept the terms" }),
});

export async function pgApplyAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = parseForm(pgApplySchema, form);
  if (parsed.error) return parsed.error;
  const d = parsed.data;
  const today = todayISO();
  if (d.dateOfBirth && d.dateOfBirth >= today) return { ok: false, message: "Check the date of birth.", errors: { dateOfBirth: "Invalid" } };
  if (d.preferredMoveIn && d.preferredMoveIn < today) return { ok: false, message: "Move-in date can't be in the past.", errors: { preferredMoveIn: "Pick today or later" } };
  if (d.guardianPhone.replace(/\D/g, "").slice(-10) === d.phone.replace(/\D/g, "").slice(-10)) return { ok: false, message: "Guardian's number should be different from yours.", errors: { guardianPhone: "Use a parent/guardian number" } };
  const ip = await clientIp();
  if (await isLimited(`pg-apply:${ip}`, 4, 60)) return fail("Too many applications from this connection. Please call us instead.");
  const dup = await db.pgApplication.findFirst({ where: { phone: d.phone, status: "PENDING" } });
  if (dup) return fail(`We already have your application (${dup.code}). We'll contact you soon.`);

  // Documents go to private storage (owner-only). Upload before the transaction; clean up on failure.
  const uploaded: string[] = [];
  let idDocFileId: string | null = null;
  let photoFileId: string | null = null;
  let otherDocFileId: string | null = null;
  try {
    idDocFileId = await uploadPrivateFromForm(form, "idDoc");
    if (idDocFileId) uploaded.push(idDocFileId);
    photoFileId = await uploadPrivateFromForm(form, "photo");
    if (photoFileId) uploaded.push(photoFileId);
    otherDocFileId = await uploadPrivateFromForm(form, "otherDoc");
    if (otherDocFileId) uploaded.push(otherDocFileId);
  } catch (e) {
    if (uploaded.length) await db.privateFile.deleteMany({ where: { id: { in: uploaded } } });
    return fail(e instanceof Error ? e.message : "Upload failed — use a photo or PDF under the size limit.");
  }
  try {
    const { dateOfBirth, preferredMoveIn, ...withTerms } = d;
    const rest = Object.fromEntries(Object.entries(withTerms).filter(([k]) => k !== "terms")) as Omit<typeof withTerms, "terms">;
    const app = await db.$transaction(async (tx) => {
      const code = await uniqueCode(tx, "PG");
      const a = await tx.pgApplication.create({
        data: { ...rest, code, dateOfBirth: dateOfBirth ? dateOnly(dateOfBirth) : null, preferredMoveIn: preferredMoveIn ? dateOnly(preferredMoveIn) : null, idDocFileId, photoFileId, otherDocFileId, agreedTermsAt: new Date() },
      });
      await notify(tx, { kind: "pg.application", title: `PG application ${a.code}: ${d.fullName}`, body: `${d.gender.toLowerCase()} · ${d.roomPreference ?? "any room"}${d.preferredMoveIn ? ` · from ${d.preferredMoveIn}` : ""}`, href: `/admin/pg/applications/${a.id}` });
      return a;
    });
    revalidatePath("/admin/pg", "layout");
    emailOwnerLater(`PG application ${app.code}: ${d.fullName}`, `New PG application from ${d.fullName} (${d.gender.toLowerCase()}). Review it in the dashboard → PG management → Applications. Personal details are only shown in the dashboard.`);
    return { ok: true, nonce: Date.now(), message: "Application submitted.", data: { code: app.code, name: d.fullName.split(" ")[0] } };
  } catch (e) {
    if (uploaded.length) await db.privateFile.deleteMany({ where: { id: { in: uploaded } } });
    throw e;
  }
}
