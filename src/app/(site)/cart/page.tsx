import type { Metadata } from "next";
import { Checkout } from "@/components/site/checkout";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { toNum } from "@/lib/format";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default async function CartPage() {
  const [s, user, items] = await Promise.all([
    getSettings(),
    getCurrentUser(),
    db.menuItem.findMany({ select: { id: true, name: true, price: true, availability: true, category: { select: { isActive: true } } } }),
  ]);
  const live = Object.fromEntries(items.map((i) => [i.id, { name: i.name, price: toNum(i.price), availability: i.category.isActive ? i.availability : "UNAVAILABLE" }]));
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 pt-28 sm:px-6 sm:pt-36 lg:px-8">
      <p className="eyebrow">Checkout</p>
      <h1 className="display mb-10 mt-3 text-6xl sm:text-7xl">Your order</h1>
      <Checkout taxPercent={Number(s.taxPercent)} taxInclusive={s.taxInclusive} live={live} user={user ? { name: user.name, phone: user.phone, address: user.address } : null} orderingEnabled={s.orderingEnabled} deliveryNote={s.deliveryNote} />
    </section>
  );
}
