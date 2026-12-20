import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Bike, CalendarHeart, UtensilsCrossed, Utensils, BedDouble } from "lucide-react";
import { Hero } from "@/components/site/home/hero";
import { DayAtBks } from "@/components/site/home/day-at-bks";
import { Reviews } from "@/components/site/home/reviews";
import { Visit } from "@/components/site/home/visit";
import { DishCard } from "@/components/site/dish-card";
import { Reveal } from "@/components/site/reveal";
import { DriftText, Kolam, Parallax, ScaleIn, VelocityMarquee } from "@/components/site/motion";
import { buttonClass, cx } from "@/components/ui";
import { getSettings, openStatus, parseHours } from "@/lib/settings";
import { getFeatured, getGallery, getGroups, getMenuStats, getPublicTeam, getStayInfo } from "@/lib/public-data";
import { rupees } from "@/lib/format";

export default async function HomePage() {
  const s = await getSettings();
  const [featured, gallery, groups, stats, team, stay] = await Promise.all([getFeatured(8), getGallery(), getGroups(), getMenuStats(), getPublicTeam(), getStayInfo()]);

  const heroImgs = [...gallery.filter((g) => g.isHero), ...gallery.filter((g) => !g.isHero && g.category === "FOOD")].slice(0, 3);
  const pick = (i: number) => (heroImgs[i] ? { url: heroImgs[i].media.url, alt: heroImgs[i].media.alt } : null);
  const interior = gallery.find((g) => g.category === "INTERIOR");
  const exterior = gallery.filter((g) => g.category === "EXTERIOR");
  const marqueeItems = ["Tiffin · Lunch · Snacks · Dinner", "North & South Indian", "BK's special donne biryani", s.promiseLine, s.deliveryNote ? "Home delivery" : null, "Students' mess & PG"].filter(Boolean) as string[];

  return (
    <>
      <Hero
        headline={s.heroHeadline ?? "Good food, made with care."}
        subtext={s.heroSubtext ?? ""}
        promise={s.promiseLine}
        status={openStatus(parseHours(s.openingHours))}
        images={[pick(0), pick(1), pick(2)]}
        whatsapp={s.whatsapp}
        bookingEnabled={s.bookingEnabled}
        founded={s.foundedYear}
      />

      {/* Scroll-reactive marquee band */}
      <div className="relative z-10 -rotate-[1.2deg] scale-[1.03] bg-ink py-5 text-ivory shadow-lift sm:py-6">
        <VelocityMarquee baseVelocity={-1.6}>
          {marqueeItems.map((m, i) => (
            <span key={i} className="display flex items-center gap-8 pr-8 text-3xl sm:text-5xl">
              {m}
              <span className="text-xl text-saffron sm:text-2xl">✦</span>
            </span>
          ))}
        </VelocityMarquee>
        <VelocityMarquee baseVelocity={1.2} className="mt-3">
          {["Idli", "Masala dosa", "Girimit", "Vada pav", "Pav bhaji", "Paneer tikka", "Donne biryani", "Ghee rice", "Momos", "Malnad coffee", "Ginger tea"].map((d) => (
            <span key={d} className="flex items-center gap-6 pr-6 text-[12px] font-bold uppercase tracking-[0.28em] text-ivory/55 sm:text-[13px]">
              {d}
              <span className="size-1 rounded-full bg-terracotta" />
            </span>
          ))}
        </VelocityMarquee>
      </div>

      {/* Story */}
      <section id="story" aria-labelledby="story-title" className="relative mx-auto max-w-7xl px-4 pb-24 pt-28 sm:px-6 sm:pb-32 sm:pt-36 lg:px-8">
        <Kolam className="absolute -left-16 top-24 hidden text-terracotta/25 lg:block" size={300} />
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <Reveal className="relative">
            <Parallax className="aspect-[4/5] rounded-[2rem] bg-cream shadow-lift" amount={8}>
              {interior ? <Image src={interior.media.url} alt={interior.caption ?? "BK's Kitchen dining room"} fill sizes="(min-width:1024px) 40vw, 90vw" className="object-cover" /> : null}
            </Parallax>
            {exterior[0] ? (
              <div className="absolute -bottom-8 -right-4 hidden w-[45%] overflow-hidden rounded-[1.4rem] border-[6px] border-ivory shadow-lift sm:block lg:-right-10">
                <div className="relative aspect-square">
                  <Image src={exterior[0].media.url} alt={exterior[0].caption ?? "BK's storefront"} fill sizes="260px" className="object-cover" />
                </div>
              </div>
            ) : null}
            <p className="mt-3 text-[12px] text-muted">{interior?.caption ?? ""} — photographed in-house.</p>
          </Reveal>

          <div>
            <Reveal>
              <p className="eyebrow">Our story</p>
              <h2 id="story-title" className="display mt-4 text-5xl sm:text-6xl">
                {s.aboutTitle}
              </h2>
              <p className="mt-6 text-[17px] leading-relaxed text-ink-soft">{s.aboutText}</p>
            </Reveal>
            {s.mission ? (
              <Reveal delay={0.1}>
                <blockquote className="mt-8 border-l-2 border-saffron pl-5">
                  <p className="display text-2xl leading-snug text-ink sm:text-[28px]">&ldquo;{s.mission}&rdquo;</p>
                  <footer className="mt-3 text-[13px] font-semibold text-muted">— Our mission, printed on every BK&rsquo;s menu</footer>
                </blockquote>
              </Reveal>
            ) : null}
            <Reveal delay={0.15}>
              <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-line pt-8 sm:grid-cols-4">
                {s.foundedYear ? (
                  <div>
                    <dt className="text-[12px] font-semibold text-muted">Since</dt>
                    <dd className="display mt-1 text-4xl">{s.foundedYear}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-[12px] font-semibold text-muted">On the menu</dt>
                  <dd className="display mt-1 text-4xl">{stats.dishes}</dd>
                </div>
                {s.fssaiNumber ? (
                  <div>
                    <dt className="text-[12px] font-semibold text-muted">Food safety</dt>
                    <dd className="mt-2 flex items-center gap-1.5 text-[14px] font-bold">
                      <BadgeCheck className="size-5 text-leaf" /> FSSAI registered
                    </dd>
                  </div>
                ) : null}
                {s.deliveryNote ? (
                  <div>
                    <dt className="text-[12px] font-semibold text-muted">Too busy to come?</dt>
                    <dd className="mt-2 flex items-center gap-1.5 text-[14px] font-bold">
                      <Bike className="size-5 text-terracotta" /> Home delivery
                    </dd>
                  </div>
                ) : null}
              </dl>
            </Reveal>
          </div>
        </div>
      </section>

      <DayAtBks
        groups={groups.map((g) => ({
          group: g.group,
          count: g.count,
          dishes: g.dishes,
          image: g.image ? { url: g.image.url, alt: g.image.alt } : null,
          firstSlug: g.categories[0]?.slug ?? "",
        }))}
      />

      {/* Featured */}
      <section aria-labelledby="featured-title" className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <Kolam className="absolute -right-24 top-6 hidden text-leaf/25 lg:block" size={280} />
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <Reveal>
            <p className="eyebrow">House favourites</p>
            <h2 id="featured-title" className="display mt-3 text-5xl sm:text-6xl">
              What people <em className="text-terracotta">come back for</em>
            </h2>
          </Reveal>
          <Link href="/menu" className={buttonClass("secondary", "lg", "self-start sm:self-auto")}>
            Full menu · {stats.dishes} dishes <ArrowRight className="size-4" />
          </Link>
        </div>
        {featured.length ? (
          <div className="mt-12 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((d, i) => (
              <Reveal key={d.id} delay={(i % 4) * 0.07}>
                <DishCard dish={d} orderingEnabled={s.orderingEnabled} />
              </Reveal>
            ))}
          </div>
        ) : null}
      </section>

      {/* Mess & PG */}
      <section aria-labelledby="stay-title" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScaleIn className="bg-ink text-ivory shadow-lift">
          <div className="relative">
            <Kolam className="absolute -left-10 -top-10 text-saffron/15" size={260} />
            <div className="grid lg:grid-cols-[1.1fr_1fr]">
              <div className="p-8 sm:p-12 lg:p-14">
                <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-saffron">For students</p>
                <h2 id="stay-title" className="display mt-4 text-5xl sm:text-6xl">
                  A mess that feeds you <em className="text-saffron">like home</em>, and a room next door.
                </h2>
                <div className="mt-8 grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="flex items-center gap-2 font-bold">
                      <Utensils className="size-5 text-saffron" /> Students&rsquo; mess
                    </p>
                    <p className="mt-2 text-[14px] leading-relaxed text-ivory/70">{s.messTimings}</p>
                    {stay.plans.length ? (
                      <p className="mt-2 text-[14px] text-ivory/70">
                        {stay.plans.map((p) => `${p.name}${p.price ? ` · ${rupees(p.price)}` : ""}`).join(" / ")}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <p className="flex items-center gap-2 font-bold">
                      <BedDouble className="size-5 text-saffron" /> PG for boys & girls
                    </p>
                    <p className="mt-2 text-[14px] leading-relaxed text-ivory/70">
                      {stay.hasRooms ? (stay.vacantBeds > 0 ? `${stay.vacantBeds} bed${stay.vacantBeds > 1 ? "s" : ""} available right now.` : "Currently full — ask to join the waitlist.") : "Limited beds available."}{" "}
                      {s.pgAmenities.slice(0, 4).join(", ")}.
                    </p>
                  </div>
                </div>
                <div className="mt-10 flex flex-wrap gap-3">
                  <Link href="/stay" className={buttonClass("primary", "lg")}>
                    Mess & PG details
                  </Link>
                  <Link href="/stay#enquire" className="inline-flex h-12 items-center rounded-full border border-ivory/25 px-6 text-[15px] font-semibold hover:bg-ivory/10">
                    Enquire
                  </Link>
                </div>
              </div>
              <div className="relative min-h-[320px]">
                {exterior[2] ?? exterior[0] ? (
                  <div className="absolute inset-0"><Parallax className="size-full" amount={10}>
                    <Image src={(exterior[2] ?? exterior[0]).media.url} alt={(exterior[2] ?? exterior[0]).caption ?? "BK's building"} fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" />
                  </Parallax></div>
                ) : null}
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent lg:bg-gradient-to-r lg:from-ink lg:via-ink/25" />
              </div>
            </div>
          </div>
        </ScaleIn>
      </section>

      {/* Gallery teaser */}
      {gallery.length >= 5 ? (
        <section aria-labelledby="gallery-title" className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-6">
            <Reveal>
              <p className="eyebrow">Gallery</p>
              <h2 id="gallery-title" className="display mt-3 text-5xl sm:text-6xl">
                Plates, places <em className="text-terracotta">&amp; people</em>
              </h2>
            </Reveal>
            <Link href="/gallery" className="hidden items-center gap-1.5 text-[15px] font-semibold text-ink hover:text-terracotta sm:inline-flex">
              View all <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-10 grid auto-rows-[160px] grid-cols-2 gap-3 sm:auto-rows-[200px] sm:gap-4 lg:grid-cols-4">
            {[gallery[3], interior, gallery[4], exterior[1] ?? gallery[5], gallery[6]].filter(Boolean).map((g, i) => (
              <Reveal
                key={g!.id + i}
                delay={i * 0.05}
                className={["row-span-2", "lg:col-span-2", "row-span-2", "", ""][i]}
              >
                <Link href="/gallery" className="group relative block size-full overflow-hidden rounded-[1.4rem] bg-cream">
                  <Parallax className="size-full" amount={9}>
                    <Image src={g!.media.url} alt={g!.caption ?? "Gallery image"} fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition duration-[1.2s] group-hover:scale-105" />
                  </Parallax>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      ) : null}

      {/* Team */}
      {team.length ? (
        <section aria-labelledby="team-title" className="relative">
          <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-[1fr_2fr] lg:items-center">
              <Reveal>
                <p className="eyebrow">Hospitality</p>
                <h2 id="team-title" className="display mt-3 text-5xl sm:text-6xl">
                  The people <em className="text-terracotta">behind the counter</em>
                </h2>
                <p className="mt-5 max-w-sm text-[16px] leading-relaxed text-muted">Real humans doing their best — through heat, long hours and the lunch rush. Be kind to the chef.</p>
              </Reveal>
              <div className={cx("grid gap-6", team.length > 1 && "sm:grid-cols-2")}>
                {team.map((m, i) => (
                  <Reveal key={m.id} delay={i * 0.08}>
                    {/* One person gets a wide card (photo beside the text) so the row never looks half-empty */}
                    <figure className={cx("group overflow-hidden rounded-[1.75rem] border border-line bg-paper shadow-soft", team.length === 1 && "sm:grid sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]")}>
                      <div className="relative aspect-[4/5] bg-cream">
                        {m.photo ? (
                          <Image src={m.photo.url} alt={m.name} fill sizes="(min-width:640px) 30vw, 90vw" className="object-cover transition duration-[1.2s] group-hover:scale-[1.04]" />
                        ) : (
                          <div className="grid size-full place-items-center">
                            <UtensilsCrossed className="size-12 text-sand" />
                          </div>
                        )}
                      </div>
                      <figcaption className={cx("p-5", team.length === 1 && "sm:flex sm:flex-col sm:justify-end sm:p-10")}>
                        <p className={cx("font-bold", team.length === 1 ? "display text-3xl font-normal sm:text-4xl" : "text-lg")}>{m.name}</p>
                        {m.publicTitle ? <p className="text-[13px] font-semibold text-terracotta">{m.publicTitle}</p> : null}
                        {m.publicBio ? <p className={cx("mt-2 leading-relaxed text-muted", team.length === 1 ? "text-[16px]" : "text-[14px]")}>{m.publicBio}</p> : null}
                      </figcaption>
                    </figure>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Big drifting type — a breath between sections */}
      <div className="pt-20" aria-hidden>
        <DriftText from={-8}>
          <p className="display whitespace-nowrap text-[clamp(4rem,13vw,11rem)] leading-none text-transparent [-webkit-text-stroke:1.2px_rgb(192_84_42/0.45)]">
            Tiffin · Lunch · Snacks · Dinner · Since 1993
          </p>
        </DriftText>
        <DriftText from={6} className="-mt-2">
          <p className="display whitespace-nowrap text-[clamp(4rem,13vw,11rem)] italic leading-none text-terracotta/85">Made fresh in Dharwad · Made fresh in Dharwad</p>
        </DriftText>
      </div>

      <Reviews placeId={s.googlePlaceId} reviewUrl={s.googleReviewUrl} mapsUrl={s.mapsUrl} />

      {/* Reserve CTA */}
      {s.bookingEnabled ? (
        <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 rounded-[2rem] bg-terracotta p-8 text-white sm:flex-row sm:items-center sm:p-12">
              <div className="flex items-center gap-5">
                <CalendarHeart className="hidden size-12 shrink-0 text-saffron-soft sm:block" strokeWidth={1.4} />
                <div>
                  <p className="display text-4xl sm:text-5xl">Coming with family or friends?</p>
                  <p className="mt-2 text-white/80">Reserve a table — birthdays, get-togethers and group dinners welcome.</p>
                </div>
              </div>
              <Link href="/reserve" className={buttonClass("dark", "lg", "shrink-0")}>
                Reserve a table
              </Link>
            </div>
          </Reveal>
        </section>
      ) : null}

      <Visit s={s} />
    </>
  );
}
