import type { Metadata } from "next";
import Link from "next/link";
import { LogOut, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, EmptyState, buttonClass } from "@/components/ui";
import { ORDER_STATUS, ORDER_TYPE, BOOKING_STATUS } from "@/lib/labels";
import { fmtDateTime, fmtDay, rupees } from "@/lib/format";
import { logoutAction, cancelMyBookingAction } from "../actions";
import { ProfileForms } from "./profile-forms";
import { ActionButton } from "@/components/forms";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser("/account");
  const [orders, bookings] = await Promise.all([
    db.order.findMany({ where: { customerId: user.id }, orderBy: { createdAt: "desc" }, take: 30, include: { _count: { select: { items: true } } } }),
    db.booking.findMany({ where: { userId: user.id }, orderBy: { date: "desc" }, take: 20 }),
  ]);

  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 pt-28 sm:px-6 sm:pt-36 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">My account</p>
          <h1 className="display mt-3 text-6xl">Hello, {user.name.split(" ")[0]}</h1>
        </div>
        <div className="flex gap-2">
          {user.role !== "CUSTOMER" ? (
            <Link href="/admin" className={buttonClass("dark", "md", "rounded-full")}>
              Open dashboard
            </Link>
          ) : null}
          <form action={logoutAction}>
            <button className={buttonClass("secondary", "md", "rounded-full")}>
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-8">
          <div>
            <h2 className="mb-4 text-xl font-bold tracking-tight">Your orders</h2>
            {orders.length === 0 ? (
              <EmptyState title="No orders yet" action={<Link href="/menu" className={buttonClass("primary", "md", "rounded-full")}>Order now</Link>}>
                Orders you place online will appear here with live status.
              </EmptyState>
            ) : (
              <Card className="divide-y divide-line">
                {orders.map((o) => (
                  <Link key={o.id} href={`/account/orders/${o.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-cream/50">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">
                        Order #{o.number} <span className="font-normal text-muted">· {ORDER_TYPE[o.type]}</span>
                      </p>
                      <p className="text-[13px] text-muted">
                        {fmtDateTime(o.createdAt)} · {o._count.items} item{o._count.items > 1 ? "s" : ""}
                      </p>
                    </div>
                    <Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge>
                    <p className="w-16 text-right font-bold tabular-nums">{rupees(o.total)}</p>
                    <ChevronRight className="size-4 text-muted" />
                  </Link>
                ))}
              </Card>
            )}
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold tracking-tight">Table bookings</h2>
              <Link href="/reserve" className="text-[14px] font-semibold text-terracotta hover:underline">
                New booking
              </Link>
            </div>
            {bookings.length === 0 ? (
              <EmptyState title="No bookings yet">Reserve a table for family dinners and get-togethers.</EmptyState>
            ) : (
              <Card className="divide-y divide-line">
                {bookings.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">
                        {fmtDay(b.date, { weekday: "short", day: "numeric", month: "short" })} · {b.time}
                      </p>
                      <p className="text-[13px] text-muted">
                        {b.partySize} guest{b.partySize > 1 ? "s" : ""}
                        {b.occasion ? ` · ${b.occasion}` : ""}
                      </p>
                    </div>
                    <Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge>
                    {["PENDING", "CONFIRMED"].includes(b.status) ? (
                      <ActionButton action={cancelMyBookingAction} fields={{ id: b.id }} confirm="Cancel this booking?" variant="ghost">
                        Cancel
                      </ActionButton>
                    ) : null}
                  </div>
                ))}
              </Card>
            )}
          </div>
        </div>

        <ProfileForms user={{ name: user.name, email: user.email, phone: user.phone ?? "", address: user.address ?? "" }} />
      </div>
    </section>
  );
}
