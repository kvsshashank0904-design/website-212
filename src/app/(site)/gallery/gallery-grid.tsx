"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { GALLERY_CATEGORY } from "@/lib/labels";
import { cx } from "@/components/ui";

type Item = { id: string; caption: string | null; category: string; url: string; thumb: string; w: number; h: number };

export function GalleryGrid({ items }: { items: Item[] }) {
  const cats = [...new Set(items.map((i) => i.category))];
  const [cat, setCat] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const shown = cat ? items.filter((i) => i.category === cat) : items;

  useEffect(() => {
    if (open === null) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => (o === null ? o : (o + 1) % shown.length));
      if (e.key === "ArrowLeft") setOpen((o) => (o === null ? o : (o - 1 + shown.length) % shown.length));
    };
    window.addEventListener("keydown", on);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", on);
      document.documentElement.style.overflow = "";
    };
  }, [open, shown.length]);

  return (
    <>
      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" onClick={() => setCat(null)} className={cx("rounded-full px-4 py-2 text-[13.5px] font-semibold", !cat ? "bg-ink text-ivory" : "bg-cream text-ink-soft hover:bg-sand")}>
          All
        </button>
        {cats.map((c) => (
          <button key={c} type="button" onClick={() => setCat(c)} className={cx("rounded-full px-4 py-2 text-[13.5px] font-semibold", cat === c ? "bg-ink text-ivory" : "bg-cream text-ink-soft hover:bg-sand")}>
            {GALLERY_CATEGORY[c] ?? c}
          </button>
        ))}
      </div>

      <div className="mt-8 columns-2 gap-3 sm:gap-4 lg:columns-3">
        {shown.map((i, idx) => (
          <button key={i.id} type="button" onClick={() => setOpen(idx)} className="group mb-3 block w-full overflow-hidden rounded-[1.4rem] bg-cream text-left sm:mb-4">
            <Image src={i.thumb} alt={i.caption ?? "Gallery photo"} width={i.w} height={i.h} sizes="(min-width:1024px) 33vw, 50vw" className="h-auto w-full transition duration-[1.2s] group-hover:scale-[1.04]" />
          </button>
        ))}
      </div>

      {open !== null && shown[open] ? (
        <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-[90] flex items-center justify-center bg-ink/92 p-4" onClick={() => setOpen(null)}>
          <button type="button" className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-ivory/10 text-ivory hover:bg-ivory/20" aria-label="Close">
            <X className="size-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((open - 1 + shown.length) % shown.length);
            }}
            className="absolute left-3 grid size-11 place-items-center rounded-full bg-ivory/10 text-ivory hover:bg-ivory/20"
            aria-label="Previous"
          >
            <ChevronLeft className="size-5" />
          </button>
          <figure className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <Image src={shown[open].url} alt={shown[open].caption ?? ""} width={shown[open].w} height={shown[open].h} sizes="90vw" className="max-h-[82vh] w-auto rounded-2xl object-contain" />
            {shown[open].caption ? <figcaption className="mt-3 text-center text-[14px] text-ivory/80">{shown[open].caption}</figcaption> : null}
          </figure>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((open + 1) % shown.length);
            }}
            className="absolute right-3 grid size-11 place-items-center rounded-full bg-ivory/10 text-ivory hover:bg-ivory/20"
            aria-label="Next"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      ) : null}
    </>
  );
}
