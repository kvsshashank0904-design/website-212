import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Check, Clock, Utensils, BedDouble, Phone, MessageCircle } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { getGallery, getStayInfo } from "@/lib/public-data";
import { rupees, telHref, waHref } from "@/lib/format";
import { MEAL, ROOM_FOR } from "@/lib/labels";
import { ContactForm } from "@/components/site/contact-form";
import { Reveal } from "@/components/site/reveal";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = {
  title: "Students' mess & PG for boys and girls",
  description: "BK's students' mess with tiffin and meal coupons, and PG accommodation for boys & girls behind JSS College, Dharwad — home-made food, RO water, CCTV, Wi-Fi, hot water and lockers.",
};

export default async function StayPage() {
  const [s, stay, gallery] = await Promise.all([getSettings(), getStayInfo(), getGallery()]);
  const building = gallery.find((g) => g.caption?.toLowerCase().includes("building")) ?? gallery.find((g) => g.category === "EXTERIOR");
  const counter = gallery.find((g) => g.caption?.toLowerCase().includes("mess")) ?? gallery.find((g) => g.category === "INTERIOR");
  // A third premises photo for the page header, different from the two used further down
  const heroPhoto = gallery.find((g) => g !== building && g !== counter && g.category === "EXTERIOR" && g.caption?.toLowerCase().includes("hotel")) ?? gallery.find((g) => g !== building && g !== counter && g.category !== "FOOD");

  return (
    <>
      <section className="grain mx-auto grid max-w-7xl items-center gap-12 px-4 pb-12 pt-28 sm:px-6 sm:pt-36 lg:grid-cols-[1.3fr_1fr] lg:px-8">
        <div>
        <p className="eyebrow">For students</p>
        <h1 className="display mt-3 max-w-4xl text-6xl sm:text-7xl xl:text-8xl">
          Mess &amp; PG, <em className="text-terracotta">next to the kitchen</em>
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">Home-made food three times a day and a safe, clean place to stay — a short walk from JSS College, Dharwad.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/mess" className={buttonClass("primary", "lg")}>
            <Utensils className="size-4" /> Join the mess
          </Link>
          <Link href="/stay/apply" className={buttonClass("dark", "lg")}>
            <BedDouble className="size-4" /> Apply for PG
          </Link>
          <a href="#enquire" className={buttonClass("secondary", "lg")}>
            Enquire
          </a>
          {s.phoneSecondary ?? s.phonePrimary ? (
            <a href={telHref((s.phoneSecondary ?? s.phonePrimary)!)} className={buttonClass("secondary", "lg")}>
              <Phone className="size-4" /> Call {s.phoneSecondary ?? s.phonePrimary}
            </a>
          ) : null}
        </div>
        </div>
        {heroPhoto ? (
          <div className="relative mx-auto aspect-[4/5] w-full max-w-md overflow-hidden rounded-t-full rounded-b-[2rem] bg-cream shadow-lift">
            <Image src={heroPhoto.media.url} alt={heroPhoto.caption ?? "BK’s Hotel"} fill priority sizes="(min-width:1024px) 30vw, 90vw" className="object-cover" />
          </div>
        ) : null}
      </section>

      {/* Mess */}
      <section aria-labelledby="mess-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <Reveal className="relative aspect-[4/3] overflow-hidden rounded-[2rem] bg-cream">
            {counter ? <Image src={counter.media.url} alt={counter.caption ?? "Mess counter"} fill sizes="(min-width:1024px) 45vw, 90vw" className="object-cover" /> : null}
          </Reveal>
          <Reveal>
            <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.16em] text-terracotta">
              <Utensils className="size-4" /> Students&rsquo; mess
            </p>
            <h2 id="mess-title" className="display mt-3 text-5xl">
              Food that tastes like home
            </h2>
            {s.messIntro ? <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">{s.messIntro}</p> : null}
            {s.messTimings ? (
              <p className="mt-6 flex gap-3 rounded-2xl bg-cream px-5 py-4 text-[15px] font-semibold">
                <Clock className="mt-0.5 size-5 shrink-0 text-terracotta" /> {s.messTimings}
              </p>
            ) : null}
            {stay.plans.length ? (
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {stay.plans.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-line bg-paper p-5">
                    <p className="font-bold">{p.name}</p>
                    <p className="mt-0.5 text-[13px] text-muted">{p.meals.map((m) => MEAL[m]).join(" · ")}</p>
                    {p.description ? <p className="mt-2 text-[13.5px] text-ink-soft">{p.description}</p> : null}
                    <p className="display mt-3 text-3xl text-terracotta">{p.price ? rupees(p.price) : <span className="text-[15px] font-semibold font-sans text-muted">Ask for current price</span>}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {s.messRules ? <p className="mt-5 text-[13px] leading-relaxed text-muted">Rules: {s.messRules}</p> : null}
            <Link href="/mess" className={buttonClass("primary", "md", "mt-6")}>
              Register for the mess →
            </Link>
          </Reveal>
        </div>
      </section>

      {/* PG */}
      <section aria-labelledby="pg-title" className="bg-paper">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
            <Reveal className="lg:order-2">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-cream">
                {building ? <Image src={building.media.url} alt={building.caption ?? "The PG building"} fill sizes="(min-width:1024px) 45vw, 90vw" className="object-cover" /> : null}
              </div>
            </Reveal>
            <Reveal>
              <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.16em] text-terracotta">
                <BedDouble className="size-4" /> PG for boys &amp; girls
              </p>
              <h2 id="pg-title" className="display mt-3 text-5xl">
                Comfortable, safe, <em className="text-terracotta">close by</em>
              </h2>
              {s.pgIntro ? <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">{s.pgIntro}</p> : null}

              {stay.hasRooms ? (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {stay.roomTypes.map((r) => (
                    <div key={`${r.type}${r.roomFor}`} className="rounded-2xl border border-line bg-ivory p-5">
                      <p className="font-bold capitalize">{r.type}</p>
                      <p className="text-[13px] text-muted">{ROOM_FOR[r.roomFor]}</p>
                      <p className="mt-3 flex items-baseline gap-1.5">
                        <span className="display text-3xl text-terracotta">{rupees(r.from)}</span>
                        <span className="text-[13px] text-muted">/ bed / month</span>
                      </p>
                      <p className={`mt-2 text-[13px] font-semibold ${r.vacant > 0 ? "text-leaf" : "text-danger"}`}>{r.vacant > 0 ? `${r.vacant} bed${r.vacant > 1 ? "s" : ""} available` : "Full right now"}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-6 inline-block rounded-full bg-saffron-soft px-4 py-2 text-[14px] font-bold text-[#8a5a12]">Limited beds available — call to check</p>
              )}

              <Link href="/stay/apply" className={buttonClass("primary", "md", "mt-6")}>
                PG admission form →
              </Link>
              {s.pgAmenities.length ? (
                <ul className="mt-8 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {s.pgAmenities.map((a) => (
                    <li key={a} className="flex items-start gap-2.5 text-[15px]">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-leaf-soft">
                        <Check className="size-3 text-leaf" strokeWidth={3} />
                      </span>
                      {a}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Reveal>
          </div>
        </div>
      </section>

      <section id="enquire" className="mx-auto max-w-4xl scroll-mt-24 px-4 py-20 sm:px-6">
        <Reveal>
          <p className="eyebrow text-center">Enquire</p>
          <h2 className="display mt-3 text-center text-5xl">Ask about mess or a room</h2>
          <p className="mx-auto mt-3 max-w-lg text-center text-muted">Send a message and we&rsquo;ll call you back. Or WhatsApp us directly.</p>
          {s.whatsapp ? (
            <div className="mt-5 text-center">
              <a href={waHref(s.whatsapp, "Hi, I'd like to know about the BK's mess / PG.")} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md", "rounded-full")}>
                <MessageCircle className="size-4 text-leaf" /> WhatsApp
              </a>
            </div>
          ) : null}
          <div className="mt-10 rounded-[2rem] border border-line bg-paper p-6 sm:p-9">
            <ContactForm defaultType="PG" />
          </div>
        </Reveal>
      </section>
    </>
  );
}
