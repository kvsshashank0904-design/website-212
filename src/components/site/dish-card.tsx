import Image from "next/image";
import { AddToCart } from "./cart";
import { DietMark, cx } from "@/components/ui";
import { rupees } from "@/lib/format";
import type { PublicDish } from "@/lib/public-data";

export function DishCard({ dish, orderingEnabled, priority }: { dish: PublicDish; orderingEnabled: boolean; priority?: boolean }) {
  const soldOut = dish.availability !== "AVAILABLE";
  return (
    <article className="group flex h-full flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.6rem] bg-cream">
        {dish.image ? (
          <Image
            src={dish.image.url}
            alt={dish.image.alt || dish.name}
            fill
            priority={priority}
            sizes="(min-width:1024px) 22vw, (min-width:640px) 45vw, 90vw"
            className={cx("object-cover transition duration-[1.2s] ease-[var(--ease-out-soft)] group-hover:scale-[1.06]", soldOut && "grayscale-[0.7] opacity-70")}
          />
        ) : (
          <div className="grid size-full place-items-center">
            <span className="display text-4xl text-sand">{dish.name.slice(0, 1)}</span>
          </div>
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className="rounded-full bg-paper/90 px-2.5 py-1 text-[11px] font-semibold text-ink-soft backdrop-blur">{dish.category}</span>
          {soldOut ? (
            <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-ivory">{dish.availability === "OUT_OF_STOCK" ? "Sold out today" : "Unavailable"}</span>
          ) : dish.tags[0] ? (
            <span className="rounded-full bg-saffron px-2.5 py-1 text-[11px] font-bold text-ink">{dish.tags[0]}</span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-1 pt-4">
        <div className="flex items-start gap-2">
          <DietMark diet={dish.diet} className="mt-1.5" />
          <h3 className="flex-1 text-[17px] font-bold leading-snug tracking-tight">{dish.name}</h3>
          <p className="display text-2xl leading-none text-terracotta">{rupees(dish.price)}</p>
        </div>
        {dish.description ? <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-muted">{dish.description}</p> : null}
        <div className="mt-auto pt-3.5">
          <AddToCart dish={{ id: dish.id, name: dish.name, price: dish.price, availability: dish.availability, diet: dish.diet, image: dish.image?.thumbUrl ?? dish.image?.url }} orderingEnabled={orderingEnabled} />
        </div>
      </div>
    </article>
  );
}
