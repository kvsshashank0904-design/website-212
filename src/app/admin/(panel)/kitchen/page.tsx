import Link from "next/link";
import { Clock } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { fmtTime } from "@/lib/format";
import { ORDER_STATUS, ORDER_TYPE } from "@/lib/labels";
import { nextStatuses, type AnyStatus } from "@/lib/order-rules";
import { PageHeader } from "@/components/admin/parts";
import { ActionButton } from "@/components/forms";
import { AutoRefresh } from "@/components/auto-refresh";
import { cx } from "@/components/ui";
import { setOrderStatusAction } from "../orders/actions";

export const metadata = { title: "Kitchen display" };

const COLUMNS = [
  { key: "new", title: "New", statuses: ["PENDING", "CONFIRMED"] },
  { key: "cooking", title: "Preparing", statuses: ["PREPARING"] },
  { key: "ready", title: "Ready to serve", statuses: ["READY"] },
] as const;

/** Minutes each order has been waiting (computed once per request, outside render). */
function waitingMinutes(orders: { id: string; createdAt: Date }[]) {
  const now = Date.now();
  return new Map(orders.map((o) => [o.id, Math.floor((now - o.createdAt.getTime()) / 60000)]));
}

export default async function KitchenPage() {
  await requirePermission("orders");
  const orders = await db.order.findMany({
    where: { status: { in: ["PENDING", "CONFIRMED", "PREPARING", "READY"] } },
    orderBy: { createdAt: "asc" },
    include: { items: { select: { id: true, name: true, quantity: true } } },
  });
  const waited = waitingMinutes(orders);

  return (
    <>
      <AutoRefresh seconds={10} />
      <PageHeader title="Kitchen display" description="Live queue, oldest first. Refreshes every 10 seconds. Tap a button to move an order on." />
      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => (col.statuses as readonly string[]).includes(o.status));
          return (
            <section key={col.key} className="rounded-2xl border border-line bg-cream/40 p-3">
              <h2 className="flex items-center justify-between px-2 pb-3 pt-1 text-[15px] font-bold">
                {col.title} <span className="rounded-full bg-ink px-2 text-[12px] text-ivory">{list.length}</span>
              </h2>
              <div className="space-y-3">
                {list.length === 0 ? <p className="px-2 py-6 text-center text-[13px] text-muted">Nothing here</p> : null}
                {list.map((o) => {
                  const mins = waited.get(o.id) ?? 0;
                  const next = nextStatuses(o.status as AnyStatus).filter((s) => s !== "CANCELLED")[0];
                  return (
                    <article key={o.id} className={cx("rounded-xl border bg-paper p-4 shadow-soft", mins >= 30 ? "border-danger" : mins >= 15 ? "border-saffron" : "border-line")}>
                      <div className="flex items-center gap-2">
                        <Link href={`/admin/orders/${o.id}`} className="text-xl font-extrabold">
                          #{o.number}
                        </Link>
                        <span className="rounded-full bg-cream px-2 py-0.5 text-[12px] font-semibold">{ORDER_TYPE[o.type]}</span>
                        {o.status === "PENDING" ? <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[12px] font-semibold text-[#8a5a12]">New</span> : null}
                        <span className={cx("ml-auto inline-flex items-center gap-1 text-[13px] font-bold tabular-nums", mins >= 30 ? "text-danger" : mins >= 15 ? "text-[#8a5a12]" : "text-muted")}>
                          <Clock className="size-3.5" /> {mins} min
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {o.customerName} · {fmtTime(o.createdAt)}
                      </p>
                      <ul className="mt-3 space-y-1 text-[15px]">
                        {o.items.map((i) => (
                          <li key={i.id}>
                            <span className="inline-block w-8 font-extrabold tabular-nums">{i.quantity}×</span>
                            {i.name}
                          </li>
                        ))}
                      </ul>
                      {o.notes ? <p className="mt-2 rounded-lg bg-saffron-soft px-2 py-1.5 text-[13px] font-medium text-[#7a4f0f]">Note: {o.notes}</p> : null}
                      {next ? (
                        <div className="mt-3">
                          <ActionButton action={setOrderStatusAction} fields={{ id: o.id, status: next }} variant="primary" size="md" className="w-full">
                            Mark {ORDER_STATUS[next].label.toLowerCase()}
                          </ActionButton>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
