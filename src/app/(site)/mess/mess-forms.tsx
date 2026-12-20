"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/forms";
import { Checkbox, Input, Textarea, cx } from "@/components/ui";
import type { ActionResult } from "@/lib/forms";
import { messJoinAction, messStatusAction } from "../actions";

type Plan = { id: string; name: string; meals: string; price: number; durationDays: number; description: string | null; mealTimings: string | null; terms: string | null };

const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function JoinForm({ plans, today, terms, payNote }: { plans: Plan[]; today: string; terms: string | null; payNote: string }) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [start, setStart] = useState(today);
  const [done, setDone] = useState<ActionResult["data"] | null>(null);
  const plan = plans.find((p) => p.id === planId);
  const end = plan ? new Date(Date.parse(`${start}T00:00:00Z`) + (plan.durationDays - 1) * 86400_000).toISOString().slice(0, 10) : null;

  if (done)
    return (
      <div className="rounded-[2rem] border border-line bg-paper p-6 sm:p-8">
        <CheckCircle2 className="size-10 text-leaf" />
        <h3 className="display mt-3 text-4xl">You&rsquo;re registered</h3>
        <p className="mt-2 text-ink-soft">Keep this reference — you&rsquo;ll need it with your mobile number to check your plan.</p>
        <p className="mt-5 inline-block rounded-2xl bg-cream px-5 py-3 font-mono text-2xl font-extrabold tracking-wider">{done.code}</p>
        <dl className="mt-5 grid grid-cols-2 gap-2 text-[15px]">
          <dt className="text-muted">Plan</dt>
          <dd className="font-semibold">{done.plan}</dd>
          <dt className="text-muted">Dates</dt>
          <dd>
            {fmt(String(done.start))} → {fmt(String(done.end))}
          </dd>
          <dt className="text-muted">Amount</dt>
          <dd className="font-semibold">{inr(Number(done.fee))}</dd>
          <dt className="text-muted">Payment</dt>
          <dd className="font-semibold text-[#8a5a12]">Pending</dd>
        </dl>
        <p className="mt-5 rounded-2xl bg-saffron-soft px-4 py-3 text-[14px] text-[#7a4f0f]">{payNote}</p>
      </div>
    );

  if (!plans.length) return <p className="rounded-2xl bg-cream p-5 text-ink-soft">Online registration opens once plans are published. Please call or WhatsApp us to join.</p>;

  return (
    <ActionForm action={messJoinAction} reset={false} onSuccess={(r) => setDone(r.data ?? null)} quiet className="space-y-5 rounded-[2rem] border border-line bg-paper p-6 sm:p-8">
      <fieldset>
        <legend className="mb-2 text-[14px] font-semibold">1 · Choose a plan</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {plans.map((p) => (
            <label key={p.id} className={cx("cursor-pointer rounded-2xl border p-4 transition", planId === p.id ? "border-terracotta bg-terracotta/5 ring-1 ring-terracotta" : "border-line hover:border-sand")}>
              <input type="radio" name="planId" value={p.id} checked={planId === p.id} onChange={() => setPlanId(p.id)} className="sr-only" />
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-bold">{p.name}</span>
                <span className="text-lg font-extrabold text-terracotta">{inr(p.price)}</span>
              </span>
              <span className="mt-0.5 block text-[12.5px] text-muted">
                {p.meals} · {p.durationDays} days
              </span>
              {p.mealTimings ? <span className="mt-1 block text-[12px] text-ink-soft">{p.mealTimings}</span> : null}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-[14px] font-semibold">2 · Start date</legend>
        <FormField name="startDate" label="Starts on">
          <Input name="startDate" type="date" min={today} value={start} onChange={(e) => setStart(e.target.value)} required />
        </FormField>
        <div className="self-end rounded-xl bg-cream/70 px-4 py-2.5 text-[14px]">
          {plan && end ? (
            <>
              Valid till <b>{fmt(end)}</b> · <b>{inr(plan.price)}</b>
            </>
          ) : null}
        </div>
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-[14px] font-semibold">3 · Your details</legend>
        <FormField name="name" label="Full name">
          <Input name="name" autoComplete="name" required />
        </FormField>
        <FormField name="phone" label="Mobile number">
          <Input name="phone" type="tel" autoComplete="tel" required />
        </FormField>
        <FormField name="email" label="Email (optional)" className="sm:col-span-2">
          <Input name="email" type="email" autoComplete="email" />
        </FormField>
        <FormField name="notes" label="Anything we should know? (optional)" className="sm:col-span-2">
          <Textarea name="notes" rows={2} placeholder="Food preferences, college, etc." />
        </FormField>
      </fieldset>
      {terms || plan?.terms ? (
        <div className="max-h-40 overflow-y-auto whitespace-pre-line rounded-xl bg-cream/60 p-4 text-[13px] text-ink-soft">
          {[terms, plan?.terms].filter(Boolean).join("\n\n")}
        </div>
      ) : null}
      <FormField name="terms" label="">
        <Checkbox name="terms" label="I agree to the mess terms" required />
      </FormField>
      <SubmitButton size="lg" className="w-full">
        Register for the mess
      </SubmitButton>
      <p className="text-center text-[12.5px] text-muted">No payment is taken online. Your plan is confirmed once payment is received at the counter.</p>
    </ActionForm>
  );
}

const STATUS: Record<string, string> = { ACTIVE: "Active", PENDING: "Awaiting payment / confirmation", UPCOMING: "Starts soon", EXPIRED: "Expired", CANCELLED: "Cancelled" };

export function StatusCheck() {
  const [res, setRes] = useState<ActionResult["data"] | null>(null);
  return (
    <div className="rounded-[2rem] border border-line bg-paper p-6">
      <ActionForm action={messStatusAction} reset={false} quiet onSuccess={(r) => setRes(r.data ?? null)} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <FormField name="phone" label="Mobile number">
          <Input name="phone" type="tel" required />
        </FormField>
        <FormField name="code" label="Reference (MS-…)">
          <Input name="code" required className="uppercase" />
        </FormField>
        <SubmitButton variant="secondary">Check</SubmitButton>
      </ActionForm>
      {res ? (
        <div className={cx("mt-4 rounded-2xl px-4 py-3 text-[14.5px]", res.status === "ACTIVE" ? "bg-leaf-soft text-leaf" : "bg-cream text-ink")}>
          <p className="font-bold">
            Hi {res.name} — {STATUS[String(res.status)] ?? res.status}
          </p>
          <p>
            {res.plan}: {fmt(String(res.start))} → {fmt(String(res.end))}
            {res.status === "ACTIVE" ? ` · ${res.daysLeft} days left` : ""}
          </p>
          {Number(res.pending) > 0 ? <p className="font-semibold text-[#8a5a12]">Pending: {inr(Number(res.pending))}</p> : <p>No amount pending.</p>}
        </div>
      ) : null}
    </div>
  );
}
