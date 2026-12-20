import Link from "next/link";
import { Plus, Download } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addDays, fmtDay, rupees, todayISO, monthStart } from "@/lib/format";
import { PO_STATUS } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";

export const metadata = { title: "Purchases" };

const TABS: Record<string, { label: string; where: Prisma.PurchaseOrderWhereInput }> = {
  open: { label: "Open", where: { status: { in: ["DRAFT", "ORDERED"] } } },
  received: { label: "Received", where: { status: "RECEIVED" } },
  cancelled: { label: "Cancelled", where: { status: "CANCELLED" } },
  all: { label: "All", where: {} },
};

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab: t } = await searchParams;
  const tab = t && t in TABS ? t : "open";
  const today = todayISO();
  const [pos, counts, monthSpend] = await Promise.all([
    db.purchaseOrder.findMany({ where: TABS[tab].where, orderBy: { createdAt: "desc" }, take: 200, include: { supplier: { select: { name: true } }, _count: { select: { lines: true } } } }),
    Promise.all(Object.entries(TABS).map(async ([k, v]) => [k, await db.purchaseOrder.count({ where: v.where })] as const)),
    db.purchaseOrder.aggregate({ where: { status: "RECEIVED", receivedOn: { gte: new Date(`${monthStart(today)}T00:00:00Z`) } }, _sum: { total: true }, _count: true }),
  ]);
  const overdue = pos.filter((p) => p.status === "ORDERED" && p.expectedOn && p.expectedOn < new Date(`${today}T00:00:00Z`)).length;

  return (
    <>
      <PageHeader
        title="Purchases"
        description="Purchase orders to suppliers. Receiving an order adds the goods to stock (with expiry dates) and can record the expense."
        actions={
          <>
            <a href={`/admin/export/purchases?from=${addDays(today, -365)}&to=${today}`} className={buttonClass("secondary")}>
              <Download className="size-4" /> CSV
            </a>
            <Link href="/admin/purchases/new" className={buttonClass()}>
              <Plus className="size-4" /> New purchase order
            </Link>
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open orders" value={counts.find((c) => c[0] === "open")?.[1] ?? 0} />
        <Stat label="Overdue deliveries" value={overdue} tone={overdue ? "bad" : undefined} sub="Past expected date" />
        <Stat label="Received this month" value={monthSpend._count} />
        <Stat label="Spent this month" value={rupees(monthSpend._sum.total ?? 0)} sub="Received purchase orders" />
      </div>
      <Tabs active={tab} tabs={Object.entries(TABS).map(([k, v]) => ({ key: k, label: v.label, href: `/admin/purchases?tab=${k}`, count: counts.find((c) => c[0] === k)?.[1] }))} />
      <Panel padded={false}>
        {pos.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No purchase orders here" action={<Link href="/admin/purchases/new" className={buttonClass()}>Create one</Link>}>
              Start from the items that are running low — quantities are suggested for you.
            </EmptyState>
          </div>
        ) : (
          <Table head={["PO", "Supplier", "Items", "Status", "Ordered", "Expected", "Received", "Total"]}>
            {pos.map((p) => (
              <tr key={p.id} className="hover:bg-cream/40">
                <td className={td}>
                  <Link href={`/admin/purchases/${p.id}`} className="font-bold text-terracotta hover:underline">
                    #{p.number}
                  </Link>
                </td>
                <td className={td}>{p.supplier?.name ?? <span className="text-muted">—</span>}</td>
                <td className={td}>{p._count.lines}</td>
                <td className={td}>
                  <Badge tone={PO_STATUS[p.status].tone}>{PO_STATUS[p.status].label}</Badge>
                </td>
                <td className={`${td} text-ink-soft`}>{p.orderedOn ? fmtDay(p.orderedOn, { day: "numeric", month: "short" }) : "—"}</td>
                <td className={`${td} text-ink-soft`}>{p.expectedOn ? fmtDay(p.expectedOn, { day: "numeric", month: "short" }) : "—"}</td>
                <td className={`${td} text-ink-soft`}>{p.receivedOn ? fmtDay(p.receivedOn, { day: "numeric", month: "short" }) : "—"}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{rupees(p.total)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
