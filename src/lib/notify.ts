import "server-only";
import { Prisma, PrismaClient } from "@prisma/client";
import { after } from "next/server";

type Client = Prisma.TransactionClient | PrismaClient;

export type NotificationKind = "order.new" | "mess.registration" | "pg.application" | "contact.message" | "booking.new";

/** In-app notification for the dashboard bell. Never throws (a failed notification must not break the business action). */
export async function notify(client: Client, n: { kind: NotificationKind; title: string; body?: string; href?: string; severity?: "info" | "warning" | "critical"; adminOnly?: boolean }) {
  try {
    await client.notification.create({ data: { kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 500), href: n.href, severity: n.severity ?? "info", adminOnly: n.adminOnly ?? true } });
  } catch (e) {
    console.error("[notify]", e instanceof Error ? e.message : e);
  }
}

/**
 * Optional outbound email (e.g. confirmation to an applicant). Sends only when
 * RESEND_API_KEY and EMAIL_FROM are configured; otherwise it is a no-op and returns false.
 * SMS / WhatsApp Business API would plug in here the same way once credentials exist.
 */
export async function sendEmail(to: string | null | undefined, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from || !to) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export const emailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM && (process.env.NOTIFY_EMAIL || process.env.ADMIN_EMAIL));

/**
 * Emails the owner a copy of an important event, after the response has been sent
 * (so a slow mail provider never delays the customer). No-op without credentials.
 */
export function emailOwnerLater(subject: string, text: string) {
  if (!emailConfigured()) return;
  after(async () => {
    await sendEmail(process.env.NOTIFY_EMAIL || process.env.ADMIN_EMAIL, subject, text);
  });
}
