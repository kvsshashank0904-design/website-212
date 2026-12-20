"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { cx } from "@/components/ui";
import { toast } from "@/components/forms";

// The cart lives in this browser only (a convenience). Prices shown here are for
// display; the server recalculates every price and checks availability at checkout.

export type CartLine = { id: string; name: string; price: number; qty: number; image?: string | null; diet: "VEG" | "EGG" | "NON_VEG" };
type CartCtx = {
  lines: CartLine[];
  count: number;
  total: number;
  add: (l: Omit<CartLine, "qty">) => void;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  ready: boolean;
};

const Ctx = createContext<CartCtx | null>(null);
const KEY = "bks-cart-v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the saved cart after mount (localStorage is browser-only)
        if (Array.isArray(parsed)) setLines(parsed.filter((l) => l && typeof l.id === "string" && l.qty > 0).slice(0, 60));
      }
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {}
  }, [lines, ready]);

  const add = useCallback((l: Omit<CartLine, "qty">) => {
    setLines((s) => {
      const found = s.find((x) => x.id === l.id);
      if (found) return s.map((x) => (x.id === l.id ? { ...x, qty: Math.min(50, x.qty + 1) } : x));
      return [...s, { ...l, qty: 1 }];
    });
    toast(`${l.name} added to your order`);
  }, []);
  const setQty = useCallback((id: string, qty: number) => {
    setLines((s) => (qty <= 0 ? s.filter((x) => x.id !== id) : s.map((x) => (x.id === id ? { ...x, qty: Math.min(50, qty) } : x))));
  }, []);
  const remove = useCallback((id: string) => setLines((s) => s.filter((x) => x.id !== id)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(
    () => ({
      lines,
      count: lines.reduce((n, l) => n + l.qty, 0),
      total: lines.reduce((n, l) => n + l.qty * l.price, 0),
      add,
      setQty,
      remove,
      clear,
      ready,
    }),
    [lines, add, setQty, remove, clear, ready],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}

export function CartButton({ className }: { className?: string }) {
  const { count, ready } = useCart();
  return (
    <Link href="/cart" className={cx("relative grid size-10 place-items-center rounded-full text-ink hover:bg-cream", className)} aria-label={`Your order, ${count} items`}>
      <ShoppingBag className="size-5" strokeWidth={1.8} />
      {ready && count > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-terracotta px-1 text-[11px] font-bold text-white">{count}</span>
      ) : null}
    </Link>
  );
}

export function AddToCart({
  dish,
  orderingEnabled,
  compact,
}: {
  dish: { id: string; name: string; price: number; availability: string; diet: CartLine["diet"]; image?: string | null };
  orderingEnabled: boolean;
  compact?: boolean;
}) {
  const { lines, add, setQty } = useCart();
  const line = lines.find((l) => l.id === dish.id);
  const available = dish.availability === "AVAILABLE";

  if (!available) {
    return (
      <span className={cx("inline-flex items-center rounded-full bg-cream px-3 font-semibold text-muted", compact ? "h-9 text-[12px]" : "h-10 text-[13px]")}>
        {dish.availability === "OUT_OF_STOCK" ? "Sold out" : "Unavailable"}
      </span>
    );
  }
  if (!orderingEnabled) return null;

  if (line) {
    return (
      <div className={cx("inline-flex items-center rounded-full border border-terracotta/30 bg-terracotta-soft text-terracotta-deep", compact ? "h-9" : "h-10")}>
        <button type="button" onClick={() => setQty(dish.id, line.qty - 1)} className="grid h-full w-9 place-items-center rounded-l-full hover:bg-terracotta/10" aria-label={`Remove one ${dish.name}`}>
          <Minus className="size-3.5" />
        </button>
        <span className="min-w-5 text-center text-[13px] font-bold tabular-nums" aria-live="polite">
          {line.qty}
        </span>
        <button type="button" onClick={() => setQty(dish.id, line.qty + 1)} className="grid h-full w-9 place-items-center rounded-r-full hover:bg-terracotta/10" aria-label={`Add one more ${dish.name}`}>
          <Plus className="size-3.5" />
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => add({ id: dish.id, name: dish.name, price: dish.price, diet: dish.diet, image: dish.image })}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper font-semibold text-ink transition hover:border-terracotta hover:bg-terracotta hover:text-white",
        compact ? "h-9 px-3.5 text-[12px]" : "h-10 px-4 text-[13px]",
      )}
      aria-label={`Add ${dish.name} to order`}
    >
      <Plus className="size-3.5" /> Add
    </button>
  );
}
