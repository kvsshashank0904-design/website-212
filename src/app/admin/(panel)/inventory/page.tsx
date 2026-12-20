import Link from "next/link";
import { Download, ShoppingCart, TrendingUp, TrendingDown } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { getInventoryForecast, type ItemForecast } from "@/lib/inventory-forecast";
import { daysAgo, fmtDay, dateOnly, qty, rupees } from "@/lib/format";
import { STOCK_STATUS } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, Tabs, td, Note } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass, cx } from "@/components/ui";
import { InventoryToolbar, MovementButton } from "./inventory-client";

export const metadata = { title: "Inventory" };

// CSV download (route handler, not a page — a plain <a> is correct here).
const CSV_BASE = "/admin/export";

const SORTS: Record<string, { label: string; fn: (a: ItemForecast, b: ItemForecast) => number }> = {
  urgency: {
    label: "Most urgent",
    fn: (a, b) => {
      const rank = { OUT: 0, LOW: 1, WATCH: 2, HEALTHY: 3, NO_DATA: 4 } as const;
      return rank[a.status] - rank[b.status] || (a.daysRemaining ?? 1e9) - (b.daysRemaining ?? 1e9) || a.name.localeCompare(b.name);
    },
  },
  name: { label: "Name", fn: (a, b) => a.name.localeCompare(b.name) },
  days: { label: "Days remaining", fn: (a, b) => (a.daysRemaining ?? 1e9) - (b.daysRemaining ?? 1e9) },
  value: { label: "Stock value", fn: (a, b) => b.quantity * b.costPerUnit - a.quantity * a.costPerUnit },
  usage: { label: "Daily usage", fn: (a, b) => (b.dailyUsage ?? 0) - (a.dailyUsage ?? 0) },
};

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ tab?: string; cat?: string; q?: string; status?: string; sort?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = sp.tab ?? "all";
  const s = await getSettings();
  const [all, suppliers, archived, moves30] = await Promise.all([
    getInventoryForecast(s),
    db.supplier.findMany({ orderBy: { name: "asc" } }),
    tab === "archived" ? db.inventoryItem.findMany({ where: { isActive: false }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    db.inventoryMovement.count({ where: { createdAt: { gte: daysAgo(30) } } }),
  ]);
  const cats = [...new Set(all.map((i) => i.category))];
  const q = sp.q?.toLowerCase().trim();
  const sort = SORTS[sp.sort ?? ""] ? sp.sort! : "urgency";
  const alerts = all.filter((i) => i.status === "OUT" || i.status === "LOW");
  const shown = all
    .filter((i) => (tab !== "low" || i.status === "OUT" || i.status === "LOW" || i.status === "WATCH") && (tab !== "expiry" || i.expiringSoon > 0 || i.expiredQty > 0))
    .filter((i) => (!sp.cat || i.category === sp.cat) && (!sp.status || i.status === sp.status) && (!q || i.name.toLowerCase().includes(q)))
    .sort(SORTS[sort].fn);
  const value = all.reduce((t, i) => t + Math.max(0, i.quantity) * i.costPerUnit, 0);
  const expiring = all.filter((i) => i.expiringSoon > 0 || i.expiredQty > 0).length;
  const href = (t: string) => `/admin/inventory?tab=${t}`;

  return (
    <>
      <PageHeader
        title="Inventory"
        description={`Stock on hand and how long it will last, from the last ${s.consumptionWindowDays} days of usage (kitchen use, order recipes and wastage).`}
        actions={
          <>
            <a href={`${CSV_BASE}/inventory`} download className={buttonClass("secondary")}>
              <Download className="size-4" /> CSV
            </a>
            <Link href="/admin/purchases/new" className={buttonClass("secondary")}>
              <ShoppingCart className="size-4" /> Purchase order
            </Link>
            <InventoryToolbar suppliers={suppliers.map((x) => ({ id: x.id, name: x.name, phone: x.phone, notes: x.notes }))} categories={cats} />
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Stock value" value={rupees(value)} sub="Quantity × average cost" />
        <Stat label="Low / out of stock" value={alerts.length} tone={alerts.length ? "bad" : "good"} href={href("low")} sub={`${all.filter((i) => i.status === "WATCH").length} more to re-order soon`} />
        <Stat label="Expiring / expired batches" value={expiring} tone={expiring ? "warn" : undefined} href={href("expiry")} sub={`Within ${s.expiryAlertDays} days`} />
        <Stat label="Stock movements (30 days)" value={moves30} sub={`${all.length} items tracked`} />
      </div>
      {all.every((i) => i.status === "NO_DATA") ? (
        <div className="mb-5">
          <Note>
            Predictions appear once stock is counted and used: record opening stock and purchases, then usage is captured automatically from orders (dish recipes) and from “Used in kitchen” / wastage entries. Set a minimum level on each item to get low-stock alerts.
          </Note>
        </div>
      ) : null}
      <Tabs
        active={tab}
        tabs={[
          { key: "all", label: "All items", href: href("all"), count: all.length },
          { key: "low", label: "Needs re-order", href: href("low"), count: all.filter((i) => ["OUT", "LOW", "WATCH"].includes(i.status)).length },
          { key: "expiry", label: "Expiry", href: href("expiry"), count: expiring },
          { key: "archived", label: "Archived", href: href("archived") },
        ]}
      />
      {tab === "archived" ? (
        <Panel padded={false}>
          {archived.length === 0 ? (
            <div className="p-5">
              <EmptyState title="No archived items" />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {archived.map((i) => (
                <li key={i.id} className="flex justify-between px-5 py-3 text-[14px]">
                  <Link href={`/admin/inventory/${i.id}`} className="font-semibold hover:underline">
                    {i.name}
                  </Link>
                  <span className="text-muted">{i.category}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : (
        <>
          <form className="mb-4 flex flex-wrap gap-2">
            <input type="hidden" name="tab" value={tab} />
            <input name="q" defaultValue={sp.q} placeholder="Search items…" className="h-9 w-52 rounded-xl border border-line bg-paper px-3 text-[13px]" />
            <select name="cat" defaultValue={sp.cat ?? ""} className="h-9 rounded-xl border border-line bg-paper px-3 text-[13px]">
              <option value="">All categories</option>
              {cats.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select name="status" defaultValue={sp.status ?? ""} className="h-9 rounded-xl border border-line bg-paper px-3 text-[13px]">
              <option value="">Any status</option>
              {Object.entries(STOCK_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <select name="sort" defaultValue={sort} className="h-9 rounded-xl border border-line bg-paper px-3 text-[13px]">
              {Object.entries(SORTS).map(([k, v]) => (
                <option key={k} value={k}>
                  Sort: {v.label}
                </option>
              ))}
            </select>
            <button className="h-9 rounded-xl bg-ink px-4 text-[13px] font-semibold text-ivory">Apply</button>
          </form>
          <Panel padded={false}>
            {shown.length === 0 ? (
              <div className="p-5">
                <EmptyState title="Nothing matches">Try another filter, or add stock items with the button above.</EmptyState>
              </div>
            ) : (
              <Table head={["Item", "Available", "Daily usage", "Days remaining", "Runs out", "Status", "Re-order", ""]}>
                {shown.map((i) => (
                  <tr key={i.id} className="hover:bg-cream/40">
                    <td className={td}>
                      <Link href={`/admin/inventory/${i.id}`} className="font-semibold hover:underline">
                        {i.name}
                      </Link>
                      <p className="text-[12px] text-muted">
                        {i.category}
                        {i.supplierName ? ` · ${i.supplierName}` : ""}
                      </p>
                    </td>
                    <td className={cx(td, "whitespace-nowrap font-semibold tabular-nums", i.quantity <= 0 && "text-danger")}>
                      {qty(i.quantity)} {i.unit}
                      {i.minStock > 0 ? <p className="text-[11.5px] font-normal text-muted">min {qty(i.minStock)}</p> : null}
                    </td>
                    <td className={cx(td, "whitespace-nowrap tabular-nums")}>
                      {i.dailyUsage !== null ? (
                        <span className="inline-flex items-center gap-1">
                          {qty(i.dailyUsage)} {i.unit}/day
                          {i.trend === "rising" ? <TrendingUp className="size-3.5 text-danger" aria-label="Usage rising" /> : i.trend === "falling" ? <TrendingDown className="size-3.5 text-leaf" aria-label="Usage falling" /> : null}
                        </span>
                      ) : (
                        <span className="text-[12.5px] text-muted">{i.note ?? "—"}</span>
                      )}
                    </td>
                    <td className={cx(td, "whitespace-nowrap font-bold tabular-nums", i.daysRemaining !== null && i.daysRemaining <= s.stockAlertDays && "text-danger")}>
                      {i.daysRemaining !== null ? `${i.daysRemaining < 1 ? "< 1" : Math.floor(i.daysRemaining)} day${i.daysRemaining >= 2 ? "s" : ""}` : "—"}
                    </td>
                    <td className={cx(td, "whitespace-nowrap text-[13px] text-ink-soft")}>{i.depletesOn ? fmtDay(dateOnly(i.depletesOn), { day: "numeric", month: "short" }) : "—"}</td>
                    <td className={td}>
                      <Badge tone={STOCK_STATUS[i.status].tone}>{STOCK_STATUS[i.status].label}</Badge>
                      {i.expiredQty > 0 ? <Badge tone="red" className="ml-1">Expired lot</Badge> : i.expiringSoon > 0 ? <Badge tone="amber" className="ml-1">Expiring</Badge> : null}
                    </td>
                    <td className={cx(td, "whitespace-nowrap text-[13px] tabular-nums")}>{i.suggestedQty > 0 ? `${qty(i.suggestedQty)} ${i.unit}` : "—"}</td>
                    <td className={td}>
                      <MovementButton item={{ id: i.id, name: i.name, unit: i.unit, quantity: i.quantity, costPerUnit: i.costPerUnit }} />
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
          <p className="mt-3 text-[12.5px] text-muted">
            Days remaining = stock ÷ average daily usage. When the last 7 days are busier than the {s.consumptionWindowDays}-day average, the busier rate is used. Items with fewer than 3 days of history or no recent usage show no prediction. Re-order suggestion covers {s.reorderCoverDays} days plus the minimum level. Change these in Settings → Inventory.
          </p>
        </>
      )}
    </>
  );
}
