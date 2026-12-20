import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { toNum, todayISO } from "@/lib/format";
import { MEAL } from "@/lib/labels";
import { JoinForm, StatusCheck } from "./mess-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Join the students' mess",
  description: "Choose a mess plan, pick a start date and register online. Pay at the counter or by UPI.",
};

export default async function MessJoinPage() {
  const [s, plans] = await Promise.all([getSettings(), db.messPlan.findMany({ where: { isActive: true, isPublic: true, price: { not: null } }, orderBy: { sortOrder: "asc" } })]);
  const today = todayISO();
  const available = plans.filter((p) => (!p.availableFrom || p.availableFrom <= new Date(`${today}T00:00:00Z`)) && (!p.availableTo || p.availableTo >= new Date(`${today}T00:00:00Z`)));
  return (
    <section className="grain mx-auto max-w-5xl px-4 pb-20 pt-28 sm:px-6 sm:pt-36">
      <p className="eyebrow">Students&rsquo; mess</p>
      <h1 className="display mt-3 text-5xl sm:text-7xl">
        Join the <em className="text-terracotta">mess</em>
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-soft">
        Pick a plan and start date, and we&rsquo;ll keep your seat. This is only for the mess — for PG accommodation use the{" "}
        <Link href="/stay/apply" className="font-semibold text-terracotta underline-offset-2 hover:underline">
          PG admission form
        </Link>
        .
      </p>
      <div className="mt-10 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <JoinForm
          today={today}
          terms={s.messTerms}
          payNote={`Please pay at the BK's counter (cash/UPI)${s.phonePrimary ? ` or call ${s.phonePrimary}` : ""}. Your plan becomes active once payment is recorded.`}
          plans={available.map((p) => ({ id: p.id, name: p.name, meals: p.meals.map((m) => MEAL[m]).join(" · "), price: toNum(p.price), durationDays: p.durationDays, description: p.description, mealTimings: p.mealTimings, terms: p.terms }))}
        />
        <div>
          <h2 className="mb-3 text-xl font-bold">Already registered?</h2>
          <p className="mb-4 text-[14px] text-ink-soft">Check whether your plan is active and how much is pending.</p>
          <StatusCheck />
        </div>
      </div>
    </section>
  );
}
