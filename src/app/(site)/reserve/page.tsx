import type { Metadata } from "next";
import Image from "next/image";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { getGallery } from "@/lib/public-data";
import { todayISO, addDays, telHref } from "@/lib/format";
import { BookingForm } from "./booking-form";

export const metadata: Metadata = { title: "Reserve a table", description: "Reserve a table at BK's Kitchen, Dharwad — family dinners, birthdays and group get-togethers." };

export default async function ReservePage() {
  const [s, user, gallery] = await Promise.all([getSettings(), getCurrentUser(), getGallery()]);
  const room = gallery.find((g) => g.category === "INTERIOR");
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 pt-28 sm:px-6 sm:pt-36 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div>
          <p className="eyebrow">Reservations</p>
          <h1 className="display mt-3 text-6xl sm:text-7xl">
            Save us a <em className="text-terracotta">table</em>
          </h1>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-muted">
            Tell us when you&rsquo;re coming and how many of you. We&rsquo;ll call or WhatsApp to confirm — usually within a few hours.
          </p>
          {room ? (
            <div className="relative mt-8 aspect-[4/3] overflow-hidden rounded-[2rem] bg-cream">
              <Image src={room.media.url} alt={room.caption ?? "Dining room"} fill sizes="(min-width:1024px) 40vw, 90vw" className="object-cover" />
            </div>
          ) : null}
        </div>
        <div className="rounded-[2rem] border border-line bg-paper p-6 shadow-soft sm:p-9">
          {s.bookingEnabled ? (
            <BookingForm min={todayISO()} max={addDays(todayISO(), 60)} user={user ? { name: user.name, phone: user.phone ?? "", email: user.email } : null} />
          ) : (
            <div className="py-10 text-center">
              <p className="text-xl font-bold">Online reservations are paused</p>
              {s.phonePrimary ? (
                <p className="mt-2 text-muted">
                  Please call us on{" "}
                  <a className="font-semibold text-terracotta" href={telHref(s.phonePrimary)}>
                    {s.phonePrimary}
                  </a>
                  .
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
