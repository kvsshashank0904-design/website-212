import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Phone } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { ORDER_FLOW, ORDER_STATUS, ORDER_TYPE, PAYMENT_STATUS } from "@/lib/labels";
import { fmtDateTime, rupees, telHref } from "@/lib/format";
import { Badge, Card, cx, buttonClass } from "@/components/ui";
import { ClearCartOnMount } from "@/components/site/checkout";
import { ActionButton } from "@/components/forms";
import { AutoRefresh } from "@/components/auto-refresh";
import { cancelMyOrderAction } from "../../../actions";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { id } = await params;
  const { placed } = await searchParams;
  const user = await requireUser(`/account/orders/${id}`);
  const [order, s] = await Promise.all([
    db.order.findFirst({ where: { id, customerId: user.id }, include: { items: true, statusEvents: { orderBy: { createdAt: "asc" } } } }),
    getSettings(),
  ]);
  if (!order) notFound();
  const cancelled = order.status === "CANCELLED";
  const stepIdx = ORDER_FLOW.indexOf(order.status as (typeof ORDER_FLOW)[number]);
  const live = !["COMPLETED", "CANCELLED"].includes(order.status);

  return (
    <section className="mx-auto max-w-3xl px-4 pb-16 pt-28 sm:px-6 sm:pt-36">
      {placed ? <ClearCartOnMount /> : null}
      {live ? <AutoRefresh seconds={20} /> : null}
      {placed ? (
        <div className="mb-8 rounded-3xl bg-leaf-soft px-6 py-5 text-leaf">
          <p className="text-lg font-bold">Thank you! Your order has been sent to the kitchen.</p>
          <p className="text-[14px]">This page updates automatically as the restaurant confirms and prepares it.</p>
        </div>
      ) : null}
      <Link href="/account" className="text-[14px] font-semibold text-muted hover:text-ink">
        ← My account
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-6xl">Order #{order.number}</h1>
        <Badge tone={ORDER_STATUS[order.status].tone} className="text-[13px]">
          {ORDER_STATUS[order.status].label}
        </Badge>
      </div>
      <p className="mt-2 text-muted">
        {ORDER_TYPE[order.type]} · placed {fmtDateTime(order.createdAt)}
      </p>

      {!cancelled ? (
        <ol className="mt-10 grid grid-cols-6 gap-1.5">
          {ORDER_FLOW.map((st, i) => (
            <li key={st} className="text-center">
              <div className={cx("mx-auto grid size-9 place-items-center rounded-full border-2 text-[13px] font-bold transition", i <= stepIdx ? "border-terracotta bg-terracotta text-white" : "border-line bg-paper text-muted")}>
                {i < stepIdx ? <Check className="size-4" /> : i + 1}
              </div>
              <p className={cx("mt-2 text-[11.5px] font-semibold sm:text-[13px]", i <= stepIdx ? "text-ink" : "text-muted")}>{ORDER_STATUS[st].label}</p>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="mt-6 rounded-2xl bg-cream px-5 py-4 text-[15px] font-medium">
        {ORDER_STATUS[order.status].customer}
        {order.cancelReason ? ` — ${order.cancelReason}` : ""}
      </p>

      <Card className="mt-8 divide-y divide-line">
        {order.items.map((i) => (
          <div key={i.id} className="flex justify-between gap-4 px-5 py-3.5 text-[15px]">
            <span>
              <span className="font-semibold tabular-nums">{i.quantity} ×</span> {i.name}
            </span>
            <span className="tabular-nums">{rupees(i.lineTotal)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between px-5 py-4">
          <span className="font-bold">Total</span>
          <span className="flex items-center gap-3">
            <Badge tone={PAYMENT_STATUS[order.paymentStatus].tone}>{PAYMENT_STATUS[order.paymentStatus].label}</Badge>
            <span className="display text-3xl">{rupees(order.total)}</span>
          </span>
        </div>
      </Card>
      {order.deliveryAddress ? <p className="mt-4 text-[14px] text-muted">Deliver to: {order.deliveryAddress}</p> : null}
      {order.notes ? <p className="mt-1 text-[14px] text-muted">Notes: {order.notes}</p> : null}

      <div className="mt-8 flex flex-wrap gap-3">
        {s.phonePrimary ? (
          <a href={telHref(s.phonePrimary)} className={buttonClass("secondary", "md", "rounded-full")}>
            <Phone className="size-4" /> Call the restaurant
          </a>
        ) : null}
        {order.status === "PENDING" ? (
          <ActionButton action={cancelMyOrderAction} fields={{ id: order.id }} confirm="Cancel this order?" variant="danger" size="md">
            Cancel order
          </ActionButton>
        ) : null}
      </div>
    </section>
  );
}
