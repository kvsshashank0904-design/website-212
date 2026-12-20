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
import { getSettings } from "@/lib/settings";
import { getInventoryForecast, itemUsageSeries } from "@/lib/inventory-forecast";
import { STOCK_STATUS } from "@/lib/labels";
import { dateOnly, fmtDay, todayISO, isoDate } from "@/lib/format";
import { UsageBars } from "@/components/admin/charts";
import { discardBatchAction } from "../actions";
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
        batches: { orderBy: [{ remaining: "desc" }, { expiryDate: { sort: "asc", nulls: "last" } }], take: 30 },
      },
    }),
    db.supplier.findMany({ orderBy: { name: "asc" } }),
    db.inventoryItem.findMany({ distinct: ["category"], select: { category: true } }),
  ]);
  if (!item) notFound();
  const settings = await getSettings();
  const [[fc], usage] = await Promise.all([getInventoryForecast(settings, [item.id]), itemUsageSeries(item.id, 30)]);
  const today = todayISO();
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
      {fc ? (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Daily usage" value={fc.dailyUsage !== null ? `${qty(fc.dailyUsage)} ${item.unit}` : "—"} sub={fc.note ?? (fc.trend ? `Trend: ${fc.trend}` : undefined)} />
          <Stat label="Days remaining" value={fc.daysRemaining !== null ? `${Math.floor(fc.daysRemaining)} days` : "—"} tone={fc.status === "OUT" || fc.status === "LOW" ? "bad" : fc.status === "WATCH" ? "warn" : undefined} sub={fc.depletesOn ? `Runs out around ${fmtDay(dateOnly(fc.depletesOn), { day: "numeric", month: "short" })}` : undefined} />
          <Stat label="Status" value={STOCK_STATUS[fc.status].label} />
          <Stat label="Suggested re-order" value={fc.suggestedQty > 0 ? `${qty(fc.suggestedQty)} ${item.unit}` : "—"} sub={`Covers ${settings.reorderCoverDays} days + minimum`} />
        </div>
      ) : null}
      <Panel title="Usage · last 30 days" className="mb-6">
        <UsageBars data={usage.map((u) => ({ label: u.date.slice(8), value: u.used, full: fmtDay(dateOnly(u.date), { day: "numeric", month: "short" }) }))} unit={item.unit} />
      </Panel>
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
          <Panel title="Batches & expiry" padded={false}>
            {item.batches.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">No batches recorded. Add an expiry date when recording a purchase to track perishable lots.</p>
            ) : (
              <ul className="divide-y divide-line text-[13.5px]">
                {item.batches.map((b) => {
                  const exp = b.expiryDate ? isoDate(b.expiryDate) : null;
                  const expired = exp !== null && exp < today && toNum(b.remaining) > 0;
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold tabular-nums">{qty(b.remaining)}</span> / {qty(b.quantity)} {item.unit}
                        <span className="text-muted"> · received {fmtDay(b.receivedOn, { day: "numeric", month: "short" })}{b.batchCode ? ` · ${b.batchCode}` : ""}</span>
                      </span>
                      {exp ? <Badge tone={expired ? "red" : exp <= isoDate(dateOnly(today)) ? "amber" : "neutral"}>{expired ? "Expired " : "Expires "}{fmtDay(b.expiryDate, { day: "numeric", month: "short" })}</Badge> : null}
                      {toNum(b.remaining) > 0 ? (
                        <ActionButton action={discardBatchAction} fields={{ batchId: b.id }} confirm={`Write off ${qty(b.remaining)} ${item.unit} as wastage?`} variant={expired ? "danger" : "ghost"}>
                          Write off
                        </ActionButton>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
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
