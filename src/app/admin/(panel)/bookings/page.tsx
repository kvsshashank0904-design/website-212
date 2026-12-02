import type { Prisma } from "@prisma/client";
import { Phone, MessageCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { dateOnly, fmtDateTime, fmtDay, telHref, todayISO, waHref } from "@/lib/format";
import { BOOKING_STATUS } from "@/lib/labels";
import { PageHeader, Panel, Tabs } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { setBookingStatusAction } from "./actions";

export const metadata = { title: "Bookings" };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePermission("bookings");
  const { tab = "upcoming" } = await searchParams;
  const today = dateOnly(todayISO());
  const where: Record<string, Prisma.BookingWhereInput> = {
    upcoming: { date: { gte: today }, status: { in: ["PENDING", "CONFIRMED"] } },
    pending: { status: "PENDING" },
    past: { OR: [{ date: { lt: today } }, { status: { in: ["COMPLETED", "REJECTED", "CANCELLED"] } }] },
  };
  const key = tab in where ? tab : "upcoming";
  const [bookings, pending] = await Promise.all([
    db.booking.findMany({ where: where[key], orderBy: key === "past" ? [{ date: "desc" }] : [{ date: "asc" }, { time: "asc" }], take: 200 }),
    db.booking.count({ where: { status: "PENDING" } }),
  ]);

  return (
    <>
      <PageHeader title="Table bookings" description="Requests from the website. Call or WhatsApp the guest, then confirm or decline." />
      <Tabs
        active={key}
        tabs={[
          { key: "upcoming", label: "Upcoming", href: "/admin/bookings" },
          { key: "pending", label: "Needs reply", href: "/admin/bookings?tab=pending", count: pending },
          { key: "past", label: "Past & closed", href: "/admin/bookings?tab=past" },
        ]}
      />
      {bookings.length === 0 ? (
        <EmptyState title="No bookings here" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {bookings.map((b) => (
            <Panel key={b.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-extrabold">
                    {fmtDay(b.date, { weekday: "short", day: "numeric", month: "short" })} · {b.time}
                  </p>
                  <p className="text-[14px]">
                    <span className="font-semibold">{b.name}</span> · {b.partySize} guest{b.partySize > 1 ? "s" : ""}
                    {b.occasion ? ` · ${b.occasion}` : ""}
                  </p>
                  {b.notes ? <p className="mt-1 text-[13px] text-muted">&ldquo;{b.notes}&rdquo;</p> : null}
                  <p className="mt-1 text-[12px] text-muted">Requested {fmtDateTime(b.createdAt)}</p>
                </div>
                <Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                <a href={telHref(b.phone)} className={buttonClass("secondary", "sm")}>
                  <Phone className="size-3.5" /> {b.phone}
                </a>
                <a
                  href={waHref(b.phone, `Hi ${b.name}, this is BK's Kitchen about your table for ${b.partySize} on ${fmtDay(b.date, { day: "numeric", month: "short" })} at ${b.time}. `)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass("secondary", "sm")}
                >
                  <MessageCircle className="size-3.5 text-leaf" /> WhatsApp
                </a>
                <span className="ml-auto flex flex-wrap gap-1.5">
                  {b.status === "PENDING" ? (
                    <>
                      <ActionButton action={setBookingStatusAction} fields={{ id: b.id, status: "CONFIRMED" }} variant="primary">
                        Confirm
                      </ActionButton>
                      <ActionButton action={setBookingStatusAction} fields={{ id: b.id, status: "REJECTED" }} confirm="Decline this booking?" variant="danger">
                        Decline
                      </ActionButton>
                    </>
                  ) : null}
                  {b.status === "CONFIRMED" ? (
                    <>
                      <ActionButton action={setBookingStatusAction} fields={{ id: b.id, status: "COMPLETED" }}>Arrived</ActionButton>
                      <ActionButton action={setBookingStatusAction} fields={{ id: b.id, status: "CANCELLED" }} confirm="Cancel this booking?" variant="ghost">
                        Cancel
                      </ActionButton>
                    </>
                  ) : null}
                </span>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
