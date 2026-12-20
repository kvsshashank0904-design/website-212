import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { getInventoryForecast } from "@/lib/inventory-forecast";
import { PageHeader } from "@/components/admin/parts";
import { PoBuilder } from "./po-builder";

export const metadata = { title: "New purchase order" };

export default async function NewPurchasePage({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const s = await getSettings();
  const [items, suppliers] = await Promise.all([getInventoryForecast(s), db.supplier.findMany({ orderBy: { name: "asc" } })]);
  return (
    <>
      <PageHeader back={{ href: "/admin/purchases", label: "Purchases" }} title="New purchase order" description={`Items that need re-ordering are pre-filled with a quantity covering ${s.reorderCoverDays} days of usage plus the minimum level. Adjust freely.`} />
      <PoBuilder
        defaultSupplier={sp.supplier ?? ""}
        suppliers={suppliers.map((x) => ({ id: x.id, name: x.name }))}
        items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, category: i.category, quantity: i.quantity, costPerUnit: i.costPerUnit, suggestedQty: i.suggestedQty, status: i.status, supplierId: i.supplierId }))}
      />
    </>
  );
}
