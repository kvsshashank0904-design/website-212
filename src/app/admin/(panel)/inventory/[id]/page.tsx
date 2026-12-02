import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { daysAgo, fmtDateTime, qty, rupees, toNum } from "@/lib/format";
import { MOVEMENT } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, td } from "@/components/admin/parts";
import { Badge } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { MovementForm } from "../inventory-client";
import { EditItem } from "./edit-item";
import { archiveInventoryItemAction } from "../actions";

export const metadata = { title: "Stock item" };

export default async function InventoryItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [item, suppliers, cats] = await Promise.all([
    db.inventoryItem.findUnique({
      where: { id },
      include: {
        supplier: true,
        movements: { orderBy: { createdAt: "desc" }, take: 200, include: { createdBy: { select: { name: true } }, order: { select: { id: true, number: true } } } },
        recipe: { include: { menuItem: { select: { name: true } } } },
      },
    }),
    db.supplier.findMany({ orderBy: { name: "asc" } }),
    db.inventoryItem.findMany({ distinct: ["category"], select: { category: true } }),
  ]);
  if (!item) notFound();
  const q = toNum(item.quantity);
  const used30 = item.movements.filter((m) => m.type === "CONSUMPTION" && m.createdAt > daysAgo(30)).reduce((s, m) => s - toNum(m.quantity), 0);

  return (
    <>
      <PageHeader
        back={{ href: "/admin/inventory", label: "Inventory" }}
        title={item.name}
        description={`${item.category} · ${item.supplier?.name ?? "no supplier set"}${item.isActive ? "" : " · archived"}`}
        actions={
          <>
            <EditItem item={{ id: item.id, name: item.name, category: item.category, unit: item.unit, minStock: toNum(item.minStock), costPerUnit: toNum(item.costPerUnit), supplierId: item.supplierId, notes: item.notes }} suppliers={suppliers} categories={cats.map((c) => c.category)} />
            <ActionButton action={archiveInventoryItemAction} fields={{ id: item.id }} confirm={item.movements.length ? (item.isActive ? "Archive this item? History is kept." : "Restore this item?") : "Delete this item?"} variant="ghost" size="md">
              {item.movements.length ? (item.isActive ? "Archive" : "Restore") : "Delete"}
            </ActionButton>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="In stock" value={`${qty(q)} ${item.unit}`} tone={q < 0 ? "bad" : toNum(item.minStock) > 0 && q <= toNum(item.minStock) ? "warn" : undefined} sub={toNum(item.minStock) ? `Alert at ${qty(item.minStock)} ${item.unit}` : "No minimum set"} />
        <Stat label="Average cost" value={rupees(item.costPerUnit, true)} sub={`per ${item.unit}`} />
        <Stat label="Stock value" value={rupees(Math.max(0, q) * toNum(item.costPerUnit))} />
        <Stat label="Used in 30 days" value={`${qty(used30)} ${item.unit}`} sub="From completed orders & manual usage" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Movement history" padded={false}>
          {item.movements.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted">No movements yet.</p>
          ) : (
            <Table head={["When", "Type", "Change", "Balance", "Cost", "Note", "By"]}>
              {item.movements.map((m) => (
                <tr key={m.id}>
                  <td className={`${td} whitespace-nowrap text-[13px] text-muted`}>{fmtDateTime(m.createdAt)}</td>
                  <td className={td}>
                    <Badge tone={MOVEMENT[m.type].tone}>{MOVEMENT[m.type].label}</Badge>
                  </td>
                  <td className={`${td} font-semibold tabular-nums ${toNum(m.quantity) < 0 ? "text-terracotta-deep" : "text-leaf"}`}>
                    {toNum(m.quantity) > 0 ? "+" : ""}
                    {qty(m.quantity)}
                  </td>
                  <td className={`${td} tabular-nums`}>{qty(m.balanceAfter)}</td>
                  <td className={`${td} tabular-nums text-muted`}>{m.unitCost ? rupees(m.unitCost, true) : "—"}</td>
                  <td className={`${td} text-[13px] text-ink-soft`}>
                    {m.order ? (
                      <Link href={`/admin/orders/${m.order.id}`} className="text-terracotta hover:underline">
                        Order #{m.order.number}
                      </Link>
                    ) : (
                      m.note ?? ""
                    )}
                    {m.expenseId ? <span className="ml-1 text-muted">· expense recorded</span> : null}
                  </td>
                  <td className={`${td} text-[13px] text-muted`}>{m.createdBy?.name ?? "—"}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <div className="space-y-6">
          {item.isActive ? (
            <Panel title="Record a stock change">
              <MovementForm item={{ id: item.id, name: item.name, unit: item.unit, quantity: q, costPerUnit: toNum(item.costPerUnit) }} />
            </Panel>
          ) : null}
          <Panel title="Used in recipes">
            {item.recipe.length ? (
              <ul className="space-y-1 text-[14px]">
                {item.recipe.map((r) => (
                  <li key={r.id} className="flex justify-between">
                    <span>{r.menuItem.name}</span>
                    <span className="tabular-nums text-muted">
                      {qty(r.quantity)} {item.unit} / portion
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13.5px] text-muted">Not linked to any dish. Link it from Menu → recipe (flask icon) to deduct it automatically when orders complete.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
