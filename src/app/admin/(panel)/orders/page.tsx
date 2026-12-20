import Link from "next/link";
import { Plus } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { fmtDateTime, istRange, rupees, todayISO, addDays } from "@/lib/format";
import { ORDER_STATUS, ORDER_TYPE, PAYMENT_STATUS } from "@/lib/labels";
import { PageHeader, Panel, Table, Tabs, td } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { DateFilter } from "@/components/admin/date-filter";

export const metadata = { title: "Orders" };

const TABS = {
  active: { label: "In progress", where: { status: { in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } } },
  completed: { label: "Completed", where: { status: "COMPLETED" } },
  cancelled: { label: "Cancelled", where: { status: "CANCELLED" } },
  all: { label: "All", where: {} },
} satisfies Record<string, { label: string; where: Prisma.OrderWhereInput }>;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string; q?: string }> }) {
  await requirePermission("orders");
  const sp = await searchParams;
  const tab = (sp.tab && sp.tab in TABS ? sp.tab : "active") as keyof typeof TABS;
  const to = sp.to ?? todayISO();
  const from = sp.from ?? (tab === "active" ? addDays(to, -30) : addDays(to, -6));
  const [start, end] = istRange(from, to);
  const q = sp.q?.trim();

  const where: Prisma.OrderWhereInput = {
    ...TABS[tab].where,
    createdAt: { gte: start, lt: end },
    ...(q ? { OR: [{ customerName: { contains: q, mode: "insensitive" } }, { customerPhone: { contains: q } }, ...(/^\d+$/.test(q) ? [{ number: Number(q) }] : [])] } : {}),
  };
  const [orders, counts, sum] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: tab === "active" ? "asc" : "desc" }, take: 200, include: { _count: { select: { items: true } } } }),
    Promise.all(Object.entries(TABS).map(async ([k, v]) => [k, await db.order.count({ where: { ...v.where, createdAt: { gte: start, lt: end } } })] as const)),
    db.order.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { total: true } }),
  ]);
  const qs = (t: string) => `/admin/orders?tab=${t}&from=${from}&to=${to}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <>
      {tab === "active" ? <AutoRefresh seconds={20} /> : null}
      <PageHeader
        title="Orders"
        description="Online orders arrive here as Pending. Completing an order deducts recipe ingredients from stock once."
        actions={
          <Link href="/admin/orders/new" className={buttonClass("primary")}>
            <Plus className="size-4" /> Counter order
          </Link>
        }
      />
      <Tabs active={tab} tabs={Object.entries(TABS).map(([k, v]) => ({ key: k, label: v.label, href: qs(k), count: counts.find((c) => c[0] === k)?.[1] }))} />
      <DateFilter from={from} to={to} extra={{ tab, ...(q ? { q } : {}) }} search={q} searchPlaceholder="Name, phone or #" />
      <Panel padded={false} className="mt-4">
        {orders.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No orders here">Try a different tab or date range.</EmptyState>
          </div>
        ) : (
          <Table head={["#", "Customer", "Type", "Items", "Placed", "Status", "Payment", "Total"]}>
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-cream/40">
                <td className={td}>
                  <Link href={`/admin/orders/${o.id}`} className="font-bold text-terracotta hover:underline">
                    #{o.number}
                  </Link>
                </td>
                <td className={td}>
                  <Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">
                    {o.customerName}
                  </Link>
                  <p className="text-[12px] text-muted">{o.customerPhone || "—"} · {o.source === "ONLINE" ? "Online" : "Counter"}</p>
                </td>
                <td className={td}>{ORDER_TYPE[o.type]}</td>
                <td className={td}>{o._count.items}</td>
                <td className={`${td} whitespace-nowrap text-ink-soft`}>{fmtDateTime(o.createdAt)}</td>
                <td className={td}>
                  <Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge>
                </td>
                <td className={td}>
                  <Badge tone={PAYMENT_STATUS[o.paymentStatus].tone}>{PAYMENT_STATUS[o.paymentStatus].label}</Badge>
                </td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{rupees(o.total)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <p className="mt-3 text-right text-[13px] text-muted">
        {orders.length} order{orders.length === 1 ? "" : "s"} · value (excluding cancelled) <span className="font-semibold text-ink">{rupees(sum._sum.total ?? 0)}</span>
      </p>
    </>
  );
}
