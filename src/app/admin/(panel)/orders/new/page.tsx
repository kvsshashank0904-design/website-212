import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { toNum } from "@/lib/format";
import { PageHeader } from "@/components/admin/parts";
import { getSettings } from "@/lib/settings";
import { CounterOrder } from "./counter-order";

export const metadata = { title: "New counter order" };

export default async function NewOrderPage() {
  await requirePermission("orders");
  const s = await getSettings();
  const items = await db.menuItem.findMany({
    orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: { id: true, name: true, price: true, availability: true, diet: true, category: { select: { name: true } } },
  });
  return (
    <>
      <PageHeader back={{ href: "/admin/orders", label: "Orders" }} title="Counter order" description="For walk-in, phone and table orders. Prices come from the current menu." />
      <CounterOrder taxPercent={Number(s.taxPercent)} taxInclusive={s.taxInclusive} items={items.map((i) => ({ id: i.id, name: i.name, price: toNum(i.price), available: i.availability === "AVAILABLE", diet: i.diet, category: i.category.name }))} />
    </>
  );
}
