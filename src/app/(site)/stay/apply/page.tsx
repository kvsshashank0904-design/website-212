import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { todayISO } from "@/lib/format";
import { ApplyForm } from "./apply-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "PG admission form",
  description: "Apply for a bed at BK's PG for students, Dharwad. We review every application and confirm the room, fee and advance.",
};

export default async function PgApplyPage() {
  const [s, rooms] = await Promise.all([getSettings(), db.pgRoom.findMany({ where: { status: "ACTIVE" }, distinct: ["type"], select: { type: true }, orderBy: { type: "asc" } })]);
  return (
    <section className="grain mx-auto max-w-3xl px-4 pb-20 pt-28 sm:px-6 sm:pt-36">
      <p className="eyebrow">PG accommodation</p>
      <h1 className="display mt-3 text-5xl sm:text-7xl">
        Student PG <em className="text-terracotta">admission</em>
      </h1>
      <p className="mt-4 text-lg text-ink-soft">
        Fill this in once. We review each application and call you to confirm the room. Fields marked * are required. Looking for meals only? Use the{" "}
        <Link href="/mess" className="font-semibold text-terracotta hover:underline">
          mess registration
        </Link>{" "}
        instead.
      </p>
      <div className="mt-10">
        <ApplyForm today={todayISO()} roomTypes={rooms.map((r) => r.type)} terms={s.pgTerms} phone={s.phoneSecondary ?? s.phonePrimary} />
      </div>
    </section>
  );
}
