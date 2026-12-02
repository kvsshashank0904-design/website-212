"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { cx } from "@/components/ui";

export type DayGroup = { group: string; count: number; dishes: string[]; image: { url: string; alt: string | null } | null; firstSlug: string };

const MOODS: Record<string, string> = {
  Breakfast: "Mornings start early — steaming idli, crisp dosa and girimit with chutney.",
  Snacks: "Evenings call for chai and something crunchy, spicy, or both.",
  "Lunch & Dinner": "Starters to share, gravies with hot breads, and plenty of rice.",
  Specials: "The dishes we're known for — donne biryani, tikka and the BK's thali.",
  Beverages: "Ginger tea, Malnad coffee, lassi and cool drinks.",
};

/** Sticky, scroll-driven walk through the day's menu (desktop). Stacked cards on mobile. */
export function DayAtBks({ groups }: { groups: DayGroup[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const i = Math.min(groups.length - 1, Math.max(0, Math.floor(v * groups.length)));
    setActive(i);
  });
  if (groups.length === 0) return null;
  const g = groups[active];

  return (
    <section aria-labelledby="day-title" className="relative">
      {/* Desktop: sticky scroll story */}
      <div ref={ref} className="relative hidden lg:block" style={{ height: `${groups.length * 85}vh` }}>
        <div className="sticky top-0 flex h-screen items-center overflow-hidden">
          <div className="mx-auto grid w-full max-w-7xl grid-cols-[1fr_1.1fr] items-center gap-16 px-8">
            <div>
              <p className="eyebrow">A day at BK&rsquo;s</p>
              <h2 id="day-title" className="display mt-4 text-6xl xl:text-7xl">
                From morning tiffin <em className="text-terracotta">to late dinner</em>
              </h2>
              <ol className="mt-10 space-y-1">
                {groups.map((x, i) => (
                  <li key={x.group}>
                    <div className={cx("flex items-baseline gap-4 border-l-2 py-2.5 pl-5 transition-all duration-500", i === active ? "border-terracotta" : "border-line opacity-45")}>
                      <span className="w-6 text-[12px] font-bold tabular-nums text-muted">{String(i + 1).padStart(2, "0")}</span>
                      <span className={cx("display transition-all duration-500", i === active ? "text-4xl" : "text-2xl")}>{x.group}</span>
                      <span className="ml-auto text-[12px] font-semibold text-muted">{x.count} dishes</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="relative h-[72vh] max-h-[640px] overflow-hidden rounded-[2rem] bg-cream shadow-lift">
              {groups.map((x, i) => (
                <motion.div
                  key={x.group}
                  aria-hidden={i !== active}
                  initial={false}
                  animate={{ opacity: i === active ? 1 : 0, scale: i === active ? 1 : 1.08 }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0"
                  style={{ zIndex: i === active ? 2 : 1 }}
                >
                  {x.image ? <Image src={x.image.url} alt={x.image.alt ?? x.group} fill sizes="45vw" className="object-cover" /> : null}
                </motion.div>
              ))}
              <div className="absolute inset-0 z-[3] bg-gradient-to-t from-ink/85 via-ink/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 z-[4] p-8 text-ivory">
                <AnimatePresence mode="wait">
                  <motion.div key={g.group} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }}>
                    <p className="max-w-md text-[17px] leading-relaxed text-ivory/90">{MOODS[g.group] ?? ""}</p>
                    <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold text-ivory/70">
                      {g.dishes.map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </p>
                    <Link href={`/menu#${g.firstSlug}`} className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-ivory px-4 py-2 text-[13px] font-bold text-ink hover:bg-saffron">
                      See {g.group.toLowerCase()} menu <ArrowUpRight className="size-4" />
                    </Link>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / tablet */}
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:hidden">
        <p className="eyebrow">A day at BK&rsquo;s</p>
        <h2 className="display mt-3 text-5xl">
          From morning tiffin <em className="text-terracotta">to late dinner</em>
        </h2>
        <div className="scrollbar-none -mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
          {groups.map((x) => (
            <Link key={x.group} href={`/menu#${x.firstSlug}`} className="relative h-[420px] w-[78%] shrink-0 snap-center overflow-hidden rounded-[1.75rem] bg-cream sm:w-[46%]">
              {x.image ? <Image src={x.image.url} alt={x.image.alt ?? x.group} fill sizes="80vw" className="object-cover" /> : null}
              <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
                <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-saffron">{x.count} dishes</p>
                <p className="display mt-1 text-4xl">{x.group}</p>
                <p className="mt-2 line-clamp-2 text-[13.5px] text-ivory/80">{MOODS[x.group] ?? x.dishes.join(" · ")}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
