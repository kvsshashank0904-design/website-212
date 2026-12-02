import type { Metadata } from "next";
import { Leaf } from "lucide-react";
import { MenuBrowser } from "@/components/site/menu-browser";
import { getMenu } from "@/lib/public-data";
import { getSettings } from "@/lib/settings";
import { DietMark } from "@/components/ui";

export const metadata: Metadata = {
  title: "Menu & online ordering",
  description: "The full BK's Kitchen menu — tiffins, starters, main course, breads, rice, BK's special biryani and thali, snacks and beverages. Order online for takeaway or delivery.",
};

export default async function MenuPage() {
  const [s, categories] = await Promise.all([getSettings(), getMenu()]);
  const total = categories.reduce((n, c) => n + c.items.length, 0);
  return (
    <>
      <section className="grain mx-auto max-w-7xl px-4 pb-8 pt-28 sm:px-6 sm:pt-36 lg:px-8">
        <p className="eyebrow">The menu · {total} dishes</p>
        <h1 className="display mt-3 text-6xl sm:text-8xl">
          Something for <em className="text-terracotta">every hour</em>
        </h1>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] text-muted">
          {s.promiseLine ? (
            <span className="inline-flex items-center gap-2 font-semibold text-leaf">
              <Leaf className="size-4" /> {s.promiseLine}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-2">
            <DietMark diet="VEG" /> Vegetarian
          </span>
          <span className="inline-flex items-center gap-2">
            <DietMark diet="EGG" /> Contains egg
          </span>
        </div>
        {!s.orderingEnabled ? (
          <p className="mt-6 rounded-2xl bg-saffron-soft px-4 py-3 text-[14px] font-medium text-[#8a5a12]">Online ordering is paused right now — please call {s.phonePrimary} to order.</p>
        ) : null}
      </section>
      <MenuBrowser categories={categories} orderingEnabled={s.orderingEnabled} />
    </>
  );
}
