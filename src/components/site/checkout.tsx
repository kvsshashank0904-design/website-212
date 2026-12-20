"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Trash2, AlertTriangle } from "lucide-react";
import { useCart } from "./cart";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { DietMark, Input, Textarea, buttonClass, cx } from "@/components/ui";
import { rupees } from "@/lib/format";
import { placeOrderAction } from "@/app/(site)/actions";
import { computeTotals } from "@/lib/pricing";

type Live = Record<string, { price: number; availability: string; name: string }>;

export function Checkout({
  live,
  user,
  orderingEnabled,
  deliveryNote,
  taxPercent = 0,
  taxInclusive = true,
}: {
  live: Live;
  user: { name: string; phone: string | null; address: string | null } | null;
  orderingEnabled: boolean;
  deliveryNote: string | null;
  taxPercent?: number;
  taxInclusive?: boolean;
}) {
  const { lines, setQty, remove, ready } = useCart();
  const [type, setType] = useState<"TAKEAWAY" | "DELIVERY" | "DINE_IN">("TAKEAWAY");

  // Reconcile with live menu: refresh prices, flag removed / sold-out dishes.
  const rows = useMemo(
    () =>
      lines.map((l) => {
        const m = live[l.id];
        return { ...l, price: m?.price ?? l.price, problem: !m ? "No longer on the menu" : m.availability !== "AVAILABLE" ? (m.availability === "OUT_OF_STOCK" ? "Sold out today" : "Unavailable right now") : null };
      }),
    [lines, live],
  );
  const hasProblems = rows.some((r) => r.problem);
  const totals = computeTotals(rows.filter((r) => !r.problem).reduce((s, r) => s + r.price * r.qty, 0), 0, taxPercent, taxInclusive);
  const total = totals.total;

  if (!ready) return <div className="h-64" />;

  if (lines.length === 0) {
    return (
      <div className="rounded-[2rem] border border-line bg-paper px-6 py-20 text-center">
        <p className="display text-5xl">Your order is empty</p>
        <p className="mt-3 text-muted">Pick a few favourites from the menu.</p>
        <Link href="/menu" className={buttonClass("primary", "lg", "mt-8")}>
          Browse the menu
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-start">
      <ul className="divide-y divide-line rounded-[2rem] border border-line bg-paper px-5 sm:px-7">
        {rows.map((r) => (
          <li key={r.id} className="flex gap-4 py-5">
            <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-cream">{r.image ? <Image src={r.image} alt="" fill sizes="64px" className="object-cover" /> : null}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2">
                <DietMark diet={r.diet} className="mt-1" />
                <p className="flex-1 font-bold leading-snug">{r.name}</p>
                <p className="font-bold tabular-nums">{rupees(r.price * r.qty)}</p>
              </div>
              {r.problem ? (
                <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-danger">
                  <AlertTriangle className="size-3.5" /> {r.problem} — please remove
                </p>
              ) : (
                <p className="mt-0.5 text-[13px] text-muted">{rupees(r.price)} each</p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <div className="inline-flex h-8 items-center rounded-full border border-line">
                  <button type="button" onClick={() => setQty(r.id, r.qty - 1)} className="grid h-full w-8 place-items-center rounded-l-full hover:bg-cream" aria-label="Decrease">
                    <Minus className="size-3.5" />
                  </button>
                  <span className="min-w-6 text-center text-[13px] font-bold tabular-nums">{r.qty}</span>
                  <button type="button" onClick={() => setQty(r.id, r.qty + 1)} disabled={!!r.problem} className="grid h-full w-8 place-items-center rounded-r-full hover:bg-cream disabled:opacity-40" aria-label="Increase">
                    <Plus className="size-3.5" />
                  </button>
                </div>
                <button type="button" onClick={() => remove(r.id)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold text-muted hover:bg-cream hover:text-danger">
                  <Trash2 className="size-3.5" /> Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="rounded-[2rem] border border-line bg-paper p-6 sm:p-7 lg:sticky lg:top-24">
        <div className="flex items-baseline justify-between">
          <p className="text-[15px] font-semibold text-muted">Total</p>
          <p className="display text-5xl">{rupees(total)}</p>
        </div>
        {totals.taxAmount > 0 ? (
          <p className="mt-1 text-[12.5px] text-muted">
            {taxInclusive ? `Includes tax ${taxPercent}% (${rupees(totals.taxAmount, true)})` : `+ tax ${taxPercent}% (${rupees(totals.taxAmount, true)}) included in total`}
          </p>
        ) : null}
        <p className="mt-1 text-[12.5px] text-muted">Pay at the counter or on delivery (cash / UPI). Prices are confirmed by the restaurant when you order.</p>

        {!orderingEnabled ? (
          <p className="mt-6 rounded-2xl bg-saffron-soft px-4 py-3 text-[14px] font-medium text-[#8a5a12]">Online ordering is paused right now. Please call us to order.</p>
        ) : !user ? (
          <div className="mt-6 rounded-2xl bg-cream p-5">
            <p className="font-bold">Sign in to place your order</p>
            <p className="mt-1 text-[13.5px] text-muted">So you can track it and see your order history.</p>
            <div className="mt-4 flex gap-2">
              <Link href="/login?next=/cart" className={buttonClass("primary", "md", "rounded-full")}>
                Sign in
              </Link>
              <Link href="/register?next=/cart" className={buttonClass("secondary", "md", "rounded-full")}>
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <ActionForm action={placeOrderAction} reset={false} className="mt-6 space-y-4">
            <input type="hidden" name="cart" value={JSON.stringify(rows.filter((r) => !r.problem).map((r) => ({ id: r.id, qty: r.qty })))} />
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-semibold text-ink-soft">How would you like it?</legend>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-cream p-1.5">
                {(
                  [
                    ["TAKEAWAY", "Pickup"],
                    ["DELIVERY", "Delivery"],
                    ["DINE_IN", "Dine-in"],
                  ] as const
                ).map(([v, l]) => (
                  <label key={v} className={cx("cursor-pointer rounded-xl py-2 text-center text-[13.5px] font-semibold transition", type === v ? "bg-paper shadow-soft" : "text-muted hover:text-ink")}>
                    <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
                    {l}
                  </label>
                ))}
              </div>
              {type === "DELIVERY" && deliveryNote ? <p className="mt-2 text-[12.5px] text-muted">{deliveryNote}</p> : null}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField name="customerName" label="Name">
                <Input name="customerName" defaultValue={user.name} autoComplete="name" />
              </FormField>
              <FormField name="customerPhone" label="Mobile">
                <Input name="customerPhone" defaultValue={user.phone ?? ""} type="tel" autoComplete="tel" />
              </FormField>
            </div>
            {type === "DELIVERY" ? (
              <FormField name="deliveryAddress" label="Delivery address">
                <Textarea name="deliveryAddress" rows={2} defaultValue={user.address ?? ""} autoComplete="street-address" />
              </FormField>
            ) : null}
            <FormField name="notes" label="Notes for the kitchen (optional)">
              <Input name="notes" placeholder="Less spicy, extra chutney…" />
            </FormField>
            <SubmitButton size="lg" className="w-full" disabled={hasProblems || total <= 0} pendingText="Placing order…">
              Place order · {rupees(total)}
            </SubmitButton>
            {hasProblems ? <p className="text-center text-[12.5px] font-semibold text-danger">Remove unavailable items to continue.</p> : null}
          </ActionForm>
        )}
      </div>
    </div>
  );
}

export function ClearCartOnMount() {
  const { clear, ready } = useCart();
  useEffect(() => {
    if (ready) clear();
  }, [ready, clear]);
  return null;
}
