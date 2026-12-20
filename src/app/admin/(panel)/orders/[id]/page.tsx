import { notFound } from "next/navigation";
import { Phone, MessageCircle, Printer } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { toNum } from "@/lib/format";
import { fmtDateTime, rupees, telHref, waHref, qty } from "@/lib/format";
import { ORDER_STATUS, ORDER_TYPE, PAYMENT_METHOD, PAYMENT_STATUS } from "@/lib/labels";
import { PageHeader, Panel } from "@/components/admin/parts";
import { Badge, buttonClass } from "@/components/ui";
import { OrderControls } from "./controls";

export const metadata = { title: "Order" };

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("orders");
  const { id } = await params;
  const s = await getSettings();
  const o = await db.order.findUnique({
    where: { id },
    include: { items: true, statusEvents: { orderBy: { createdAt: "asc" }, include: { byUser: { select: { name: true } } } }, movements: { include: { item: { select: { name: true, unit: true } } } } },
  });
  if (!o) notFound();

  return (
    <>
      <PageHeader
        back={{ href: "/admin/orders", label: "Orders" }}
        title={`Order #${o.number}`}
        description={`${ORDER_TYPE[o.type]} · ${o.source === "ONLINE" ? "Online" : "Counter"} · ${fmtDateTime(o.createdAt)}`}
        actions={
          <>
            <Badge tone={ORDER_STATUS[o.status].tone} className="h-8 px-3 text-[13px]">
              {ORDER_STATUS[o.status].label}
            </Badge>
            <a href={`/admin/print/${o.id}`} target="_blank" className={buttonClass("secondary", "sm")}>
              <Printer className="size-4" /> Bill
            </a>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title="Items" padded={false}>
            <ul className="divide-y divide-line">
              {o.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-4 px-5 py-3 text-[14.5px]">
                  <span>
                    <span className="font-bold tabular-nums">{i.quantity} ×</span> {i.name} <span className="text-muted">@ {rupees(i.unitPrice)}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{rupees(i.lineTotal)}</span>
                </li>
              ))}
              {Number(o.discount) > 0 ? (
                <li className="flex justify-between px-5 py-2.5 text-[14px] text-muted">
                  <span>Discount</span>
                  <span className="tabular-nums">− {rupees(o.discount)}</span>
                </li>
              ) : null}
              {toNum(o.taxAmount) > 0 ? (
                <li className="flex justify-between px-5 py-2.5 text-[14px] text-muted">
                  <span>Tax {toNum(o.taxPercent)}%{o.taxInclusive ? " (included in prices)" : ""}</span>
                  <span className="tabular-nums">{o.taxInclusive ? "" : "+ "}{rupees(o.taxAmount, true)}</span>
                </li>
              ) : null}
              <li className="flex items-center justify-between px-5 py-4">
                <span className="font-bold">Total</span>
                <span className="text-2xl font-extrabold tabular-nums">{rupees(o.total)}</span>
              </li>
            </ul>
          </Panel>
          <Panel title="Timeline" padded={false}>
            <ol className="divide-y divide-line">
              {o.statusEvents.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-[13.5px]">
                  <Badge tone={ORDER_STATUS[e.status].tone}>{ORDER_STATUS[e.status].label}</Badge>
                  <span className="text-ink-soft">{e.note}</span>
                  <span className="ml-auto text-[12.5px] text-muted">
                    {e.byUser?.name ?? "—"} · {fmtDateTime(e.createdAt)}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          {o.movements.length ? (
            <Panel title="Stock movements for this order" padded={false}>
              <ul className="divide-y divide-line text-[13.5px]">
                {o.movements.map((m) => (
                  <li key={m.id} className="flex justify-between px-5 py-2">
                    <span>{m.item.name} <span className="text-[12px] text-muted">· {m.type === "REVERSAL" ? "put back" : "used"}</span></span>
                    <span className="tabular-nums text-terracotta-deep">
                      {qty(m.quantity)} {m.item.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            <p className="font-bold">{o.customerName}</p>
            {o.customerPhone ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={telHref(o.customerPhone)} className={buttonClass("secondary", "sm")}>
                  <Phone className="size-3.5" /> {o.customerPhone}
                </a>
                <a href={waHref(o.customerPhone, `Hi ${o.customerName}, about your BK's Kitchen order #${o.number}: `)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                  <MessageCircle className="size-3.5 text-leaf" /> WhatsApp
                </a>
              </div>
            ) : null}
            {o.deliveryAddress ? <p className="mt-3 text-[14px] text-ink-soft">📍 {o.deliveryAddress}</p> : null}
            {o.notes ? <p className="mt-3 rounded-xl bg-saffron-soft px-3 py-2 text-[13.5px] text-[#7a4f0f]">Note: {o.notes}</p> : null}
            {o.cancelReason ? <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-[13.5px] text-danger">Cancelled: {o.cancelReason}</p> : null}
          </Panel>
          <Panel title="Payment">
            <p className="flex items-center gap-2">
              <Badge tone={PAYMENT_STATUS[o.paymentStatus].tone}>{PAYMENT_STATUS[o.paymentStatus].label}</Badge>
              {o.paymentMethod ? <span className="text-[13.5px] text-muted">{PAYMENT_METHOD[o.paymentMethod]}</span> : null}
              {o.paidAt ? <span className="text-[12.5px] text-muted">· {fmtDateTime(o.paidAt)}</span> : null}
            </p>
            {o.paymentRef ? <p className="mt-2 text-[13px] text-muted">Transaction ID: <span className="font-mono">{o.paymentRef}</span></p> : null}
            {toNum(o.refundAmount) > 0 ? (
              <p className="mt-2 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
                Refunded {rupees(o.refundAmount, true)}{o.refundReason ? ` — ${o.refundReason}` : ""} {o.refundedAt ? `(${fmtDateTime(o.refundedAt)})` : ""}
              </p>
            ) : null}
          </Panel>
          <OrderControls
            id={o.id}
            status={o.status}
            paymentStatus={o.paymentStatus}
            paymentMethod={o.paymentMethod}
            paymentRef={o.paymentRef}
            stockDeducted={!!o.inventoryDeductedAt && !o.inventoryReversedAt}
            stage={s.stockDeductStage}
            canRefund={user.role === "ADMIN"}
            refundable={Math.max(0, Math.round((toNum(o.total) - toNum(o.refundAmount)) * 100) / 100)}
          />
        </div>
      </div>
    </>
  );
}
