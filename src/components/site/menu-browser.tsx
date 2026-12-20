"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { AddToCart, useCart } from "./cart";
import { DietMark, cx } from "@/components/ui";
import { rupees } from "@/lib/format";
import type { PublicDish } from "@/lib/public-data";

type Cat = { id: string; name: string; slug: string; group: string | null; description: string | null; image: { url: string; alt: string | null } | null; items: PublicDish[] };

export function MenuBrowser({ categories, orderingEnabled }: { categories: Cat[]; orderingEnabled: boolean }) {
  const [q, setQ] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [hideSoldOut, setHideSoldOut] = useState(false);
  const [active, setActive] = useState(categories[0]?.slug ?? "");
  const navRef = useRef<HTMLDivElement>(null);
  const { count, total, ready } = useCart();

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return categories
      .map((c) => ({
        ...c,
        items: c.items.filter(
          (i) =>
            (!vegOnly || i.diet === "VEG") &&
            (!hideSoldOut || i.availability === "AVAILABLE") &&
            (!term || i.name.toLowerCase().includes(term) || c.name.toLowerCase().includes(term) || i.tags.some((t) => t.toLowerCase().includes(term))),
        ),
      }))
      .filter((c) => c.items.length > 0);
  }, [categories, q, vegOnly, hideSoldOut]);

  // Scroll-spy for the category bar
  useEffect(() => {
    const els = filtered.map((c) => document.getElementById(c.slug)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-140px 0px -60% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [filtered]);

  useEffect(() => {
    const chip = navRef.current?.querySelector<HTMLElement>(`[data-slug="${active}"]`);
    chip?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [active]);

  const resultCount = filtered.reduce((n, c) => n + c.items.length, 0);

  return (
    <>
      <div className="sticky top-16 z-30 border-b border-line bg-ivory/90 backdrop-blur-xl sm:top-[72px]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2 py-3">
            <label className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search dosa, biryani, paneer…"
                className="h-10 w-full rounded-full border border-line bg-paper pl-10 pr-9 text-[14px] focus:border-terracotta focus:outline-none focus:ring-4 focus:ring-terracotta/10"
                aria-label="Search the menu"
              />
              {q ? (
                <button type="button" onClick={() => setQ("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-cream" aria-label="Clear search">
                  <X className="size-3.5" />
                </button>
              ) : null}
            </label>
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              aria-pressed={vegOnly}
              className={cx("inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition", vegOnly ? "border-leaf bg-leaf-soft text-leaf" : "border-line bg-paper text-ink-soft hover:border-ink/30")}
            >
              <DietMark diet="VEG" /> Veg only
            </button>
            <button
              type="button"
              onClick={() => setHideSoldOut((v) => !v)}
              aria-pressed={hideSoldOut}
              className={cx("inline-flex h-10 items-center rounded-full border px-4 text-[13px] font-semibold transition", hideSoldOut ? "border-ink bg-ink text-ivory" : "border-line bg-paper text-ink-soft hover:border-ink/30")}
            >
              Available now
            </button>
          </div>
          <div ref={navRef} className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            {filtered.map((c) => (
              <a
                key={c.slug}
                data-slug={c.slug}
                href={`#${c.slug}`}
                className={cx(
                  "inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition-colors duration-200",
                  active === c.slug ? "bg-terracotta text-white" : "bg-cream/70 text-ink-soft hover:bg-cream",
                )}
              >
                {c.name}
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-32 pt-10 sm:px-6 lg:px-8">
        {resultCount === 0 ? (
          <div className="py-24 text-center">
            <p className="display text-4xl">Nothing matches &ldquo;{q}&rdquo;</p>
            <p className="mt-2 text-muted">Try another dish, or clear the filters.</p>
          </div>
        ) : null}

        {filtered.map((c) => (
          <section key={c.slug} id={c.slug} className="scroll-mt-44 border-b border-line py-12 last:border-0" aria-labelledby={`h-${c.slug}`}>
            <div className="grid gap-8 lg:grid-cols-[280px_1fr] lg:gap-14">
              <div className="lg:sticky lg:top-48 lg:self-start">
                {c.group ? <p className="eyebrow">{c.group}</p> : null}
                <h2 id={`h-${c.slug}`} className="display mt-2 text-4xl sm:text-5xl">
                  {c.name}
                </h2>
                {c.description ? <p className="mt-2 text-[14px] text-muted">{c.description}</p> : null}
                {c.image ? (
                  <div className="relative mt-5 hidden aspect-[4/3] overflow-hidden rounded-[1.4rem] bg-cream lg:block">
                    <Image src={c.image.url} alt={c.image.alt ?? c.name} fill sizes="280px" className="object-cover" />
                  </div>
                ) : null}
              </div>
              <ul className="grid gap-x-10 sm:grid-cols-2">
                {c.items.map((d) => {
                  const off = d.availability !== "AVAILABLE";
                  return (
                    <li key={d.id} className={cx("group flex gap-4 border-b border-dashed border-line py-4", off && "opacity-60")}>
                      {d.image ? (
                        <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-cream shadow-soft sm:size-[88px]">
                          <Image src={d.image.thumbUrl ?? d.image.url} alt={d.image.alt ?? d.name} fill sizes="88px" className={cx("object-cover transition duration-500 group-hover:scale-105", off && "grayscale")} />
                        </div>
                      ) : (
                        // Keeps every row aligned when a dish has no photo yet
                        <div aria-hidden className="grid size-20 shrink-0 place-items-center rounded-2xl border border-dashed border-sand bg-cream/60 sm:size-[88px]">
                          <UtensilsCrossed className="size-6 text-sand" strokeWidth={1.5} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <DietMark diet={d.diet} className="mt-1" />
                          <h3 className="flex-1 text-[15.5px] font-bold leading-snug">{d.name}</h3>
                          <span className="shrink-0 text-[15.5px] font-bold tabular-nums text-terracotta-deep">{rupees(d.price)}</span>
                        </div>
                        {d.description ? <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{d.description}</p> : null}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <AddToCart compact dish={{ id: d.id, name: d.name, price: d.price, availability: d.availability, diet: d.diet, image: d.image?.thumbUrl ?? null }} orderingEnabled={orderingEnabled} />
                          {d.tags.map((t) => (
                            <span key={t} className="rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-[#8a5a12]">
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        ))}
      </div>

      {/* Floating order bar */}
      {ready && count > 0 && orderingEnabled ? (
        <div className="fixed inset-x-0 bottom-4 z-40 px-4">
          <Link href="/cart" className="mx-auto flex max-w-md items-center gap-3 rounded-full bg-ink py-2.5 pl-5 pr-2.5 text-ivory shadow-lift transition hover:bg-ink-soft">
            <ShoppingBag className="size-5 text-saffron" />
            <span className="text-[14px] font-semibold">
              {count} item{count > 1 ? "s" : ""} · {rupees(total)}
            </span>
            <span className="ml-auto rounded-full bg-terracotta px-4 py-2 text-[13px] font-bold">View order</span>
          </Link>
        </div>
      ) : null}
    </>
  );
}
