import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { daysAgo, qty, rupees, toNum } from "@/lib/format";
import { inventoryValue } from "@/lib/finance";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { Badge, EmptyState } from "@/components/ui";
import { InventoryToolbar, MovementButton } from "./inventory-client";

export const metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ tab?: string; cat?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = sp.tab ?? "all";
  const [items, suppliers, value, monthMoves] = await Promise.all([
    db.inventoryItem.findMany({ where: { isActive: tab !== "archived" }, orderBy: [{ category: "asc" }, { name: "asc" }], include: { supplier: { select: { name: true } } } }),
    db.supplier.findMany({ orderBy: { name: "asc" } }),
    inventoryValue(),
    db.inventoryMovement.groupBy({ by: ["type"], where: { createdAt: { gte: daysAgo(30) } }, _count: true }),
  ]);
  const isLow = (i: (typeof items)[number]) => toNum(i.quantity) < 0 || (toNum(i.minStock) > 0 && toNum(i.quantity) <= toNum(i.minStock));
  const cats = [...new Set(items.map((i) => i.category))];
  const q = sp.q?.toLowerCase().trim();
  const shown = items.filter((i) => (tab !== "low" || isLow(i)) && (!sp.cat || i.category === sp.cat) && (!q || i.name.toLowerCase().includes(q)));
  const lowCount = items.filter(isLow).length;
  const href = (t: string) => `/admin/inventory?tab=${t}${sp.cat ? `&cat=${encodeURIComponent(sp.cat)}` : ""}`;

  return (
    <>
      <PageHeader title="Inventory" description="Every stock change is a recorded movement — purchases, usage, wastage, recounts — so the quantity always has a history." actions={<InventoryToolbar suppliers={suppliers.map((s) => ({ id: s.id, name: s.name, phone: s.phone, notes: s.notes }))} categories={cats} />} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Stock value" value={rupees(value)} sub="Quantity × average cost" />
        <Stat label="Items tracked" value={items.length} />
        <Stat label="Low / negative" value={lowCount} tone={lowCount ? "bad" : "good"} href={href("low")} />
        <Stat label="Movements (30 days)" value={monthMoves.reduce((s, m) => s + m._count, 0)} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "all", label: "All items", href: href("all") },
          { key: "low", label: "Low stock", href: href("low"), count: lowCount },
          { key: "archived", label: "Archived", href: "/admin/inventory?tab=archived" },
        ]}
      />
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="tab" value={tab} />
        <input name="q" defaultValue={sp.q} placeholder="Search items…" className="h-9 w-52 rounded-xl border border-line bg-paper px-3 text-[13px]" />
        <select name="cat" defaultValue={sp.cat ?? ""} className="h-9 rounded-xl border border-line bg-paper px-3 text-[13px]">
          <option value="">All categories</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button className="h-9 rounded-xl bg-ink px-4 text-[13px] font-semibold text-ivory">Filter</button>
      </form>
      <Panel padded={false}>
        {shown.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No items">Add stock items with the button above.</EmptyState>
          </div>
        ) : (
          <Table head={["Item", "Category", "In stock", "Min level", "Cost / unit", "Value", "Supplier", "Updated", ""]}>
            {shown.map((i) => {
              const low = isLow(i);
              return (
                <tr key={i.id} className="hover:bg-cream/40">
                  <td className={td}>
                    <Link href={`/admin/inventory/${i.id}`} className="font-semibold hover:underline">
                      {i.name}
                    </Link>
                  </td>
                  <td className={`${td} text-ink-soft`}>{i.category}</td>
                  <td className={`${td} whitespace-nowrap font-semibold tabular-nums`}>
                    <span className={toNum(i.quantity) < 0 ? "text-danger" : low ? "text-[#8a5a12]" : ""}>
                      {qty(i.quantity)} {i.unit}
                    </span>
                    {low ? <Badge tone="red" className="ml-2">Low</Badge> : null}
                  </td>
                  <td className={`${td} tabular-nums text-muted`}>{toNum(i.minStock) ? `${qty(i.minStock)} ${i.unit}` : "—"}</td>
                  <td className={`${td} tabular-nums`}>{toNum(i.costPerUnit) ? rupees(i.costPerUnit, true) : "—"}</td>
                  <td className={`${td} tabular-nums`}>{rupees(Math.max(0, toNum(i.quantity)) * toNum(i.costPerUnit))}</td>
                  <td className={`${td} text-ink-soft`}>{i.supplier?.name ?? "—"}</td>
                  <td className={`${td} whitespace-nowrap text-[12.5px] text-muted`}>{i.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                  <td className={td}>
                    <MovementButton item={{ id: i.id, name: i.name, unit: i.unit, quantity: toNum(i.quantity), costPerUnit: toNum(i.costPerUnit) }} />
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </>
  );
}
