import { MapPin, Phone, MessageCircle, Clock, Navigation } from "lucide-react";
import type { Settings } from "@/lib/settings";
import { DAY_NAMES, fmt12, parseHours } from "@/lib/settings";
import { istWeekday, telHref, waHref } from "@/lib/format";
import { ContactForm } from "../contact-form";
import { Reveal } from "../reveal";
import { buttonClass } from "@/components/ui";

export function Visit({ s }: { s: Settings }) {
  const hours = parseHours(s.openingHours);
  const q = s.mapsEmbedQuery || `${s.brandName} ${s.addressLine ?? ""} ${s.city ?? ""}`;
  const embedKey = process.env.GOOGLE_MAPS_EMBED_API_KEY;
  const embed = embedKey
    ? `https://www.google.com/maps/embed/v1/place?key=${embedKey}&q=${encodeURIComponent(q)}`
    : `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&output=embed`;
  const directions = s.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  const phones = [s.phonePrimary, s.phoneSecondary, s.phoneTertiary].filter(Boolean) as string[];
  const todayIdx = istWeekday();

  return (
    <section id="visit" aria-labelledby="visit-title" className="bg-cream/60">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <Reveal>
          <p className="eyebrow">Visit us</p>
          <h2 id="visit-title" className="display mt-3 max-w-3xl text-5xl sm:text-6xl">
            Behind JSS College, <em className="text-terracotta">Dharwad</em>
          </h2>
        </Reveal>

        <div className="mt-12 grid gap-8 lg:grid-cols-[1.15fr_1fr]">
          <Reveal className="overflow-hidden rounded-[2rem] border border-line bg-paper">
            <div className="relative aspect-[4/3] w-full bg-sand sm:aspect-[16/10]">
              <iframe title={`Map to ${s.brandName}`} src={embed} className="absolute inset-0 size-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
            <div className="grid gap-6 p-6 sm:grid-cols-2 sm:p-8">
              <div>
                <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em] text-muted">
                  <MapPin className="size-4" /> Address
                </p>
                <p className="mt-2 text-[15px] leading-relaxed">
                  {s.addressLine}
                  <br />
                  {s.city} {s.pincode}
                </p>
                <a href={directions} target="_blank" rel="noopener noreferrer" className={buttonClass("dark", "md", "mt-4 rounded-full")}>
                  <Navigation className="size-4" /> Get directions
                </a>
              </div>
              <div>
                <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em] text-muted">
                  <Clock className="size-4" /> Opening hours
                </p>
                <ul className="mt-2 space-y-1 text-[14px]">
                  {hours.map((h) => (
                    <li key={h.day} className={`flex justify-between gap-4 ${h.day === todayIdx ? "font-bold text-ink" : "text-ink-soft"}`}>
                      <span>{DAY_NAMES[h.day]}</span>
                      <span className="tabular-nums">{h.closed ? "Closed" : `${fmt12(h.open)} – ${fmt12(h.close)}`}</span>
                    </li>
                  ))}
                </ul>
                {s.hoursNote ? <p className="mt-2 text-[12.5px] text-muted">{s.hoursNote}</p> : null}
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.1} className="flex flex-col gap-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {phones.slice(0, 2).map((p, i) => (
                <a key={p} href={telHref(p)} className="group rounded-3xl border border-line bg-paper p-5 transition hover:border-terracotta">
                  <Phone className="size-5 text-terracotta" />
                  <p className="mt-3 text-[12px] font-bold uppercase tracking-[0.14em] text-muted">{i === 0 ? "Call BK's Kitchen" : "Call BK's Hotel"}</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">+91 {p.slice(0, 5)} {p.slice(5)}</p>
                </a>
              ))}
              {s.whatsapp ? (
                <a href={waHref(s.whatsapp, "Hi BK's Kitchen!")} target="_blank" rel="noopener noreferrer" className="rounded-3xl border border-line bg-paper p-5 transition hover:border-leaf sm:col-span-2">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-full bg-leaf-soft">
                      <MessageCircle className="size-5 text-leaf" />
                    </span>
                    <div>
                      <p className="font-bold">WhatsApp us</p>
                      <p className="text-[13.5px] text-muted">{s.deliveryNote ?? "Orders, catering and enquiries."}</p>
                    </div>
                  </div>
                </a>
              ) : null}
            </div>
            <div className="rounded-[2rem] border border-line bg-paper p-6 sm:p-8">
              <p className="text-xl font-bold tracking-tight">Send us a message</p>
              <p className="mb-5 mt-1 text-[14px] text-muted">Catering, bulk orders, mess or PG enquiries — we reply by phone or WhatsApp.</p>
              <ContactForm />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
