import Image from "next/image";
import Link from "next/link";
import { MapPin, Phone, MessageCircle } from "lucide-react";
import { Instagram, Facebook, Youtube } from "./brand-icons";
import type { Settings } from "@/lib/settings";
import { parseHours, fmt12, DAY_NAMES } from "@/lib/settings";
import { telHref, waHref } from "@/lib/format";

export function Footer({ s, categories }: { s: Settings; categories: { name: string; slug: string }[] }) {
  const hours = parseHours(s.openingHours);
  const sameEveryDay = hours.length === 7 && hours.every((h) => !h.closed && h.open === hours[0].open && h.close === hours[0].close);
  const phones = [s.phonePrimary, s.phoneSecondary, s.phoneTertiary].filter(Boolean) as string[];
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-24 overflow-hidden bg-ink text-ivory/80">
      <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-terracotta/20 blur-3xl" aria-hidden />
      <div className="mx-auto max-w-7xl px-4 pb-10 pt-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Image src="/brand/logo.webp" alt="BK's Kitchen logo" width={56} height={56} />
              <div>
                <p className="display text-3xl text-ivory">{s.brandName}</p>
                <p className="text-[12px] uppercase tracking-[0.2em] text-ivory/50">{s.tagline}</p>
              </div>
            </div>
            {s.mission ? <p className="mt-5 max-w-sm text-[14px] leading-relaxed text-ivory/60">{s.mission}</p> : null}
            <div className="mt-6 flex gap-2">
              {s.instagramUrl ? (
                <a href={s.instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid size-10 place-items-center rounded-full bg-ivory/10 hover:bg-terracotta">
                  <Instagram className="size-4.5" />
                </a>
              ) : null}
              {s.facebookUrl ? (
                <a href={s.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="grid size-10 place-items-center rounded-full bg-ivory/10 hover:bg-terracotta">
                  <Facebook className="size-4.5" />
                </a>
              ) : null}
              {s.youtubeUrl ? (
                <a href={s.youtubeUrl} target="_blank" rel="noopener noreferrer" aria-label="YouTube" className="grid size-10 place-items-center rounded-full bg-ivory/10 hover:bg-terracotta">
                  <Youtube className="size-4.5" />
                </a>
              ) : null}
              {s.whatsapp ? (
                <a href={waHref(s.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="grid size-10 place-items-center rounded-full bg-ivory/10 hover:bg-terracotta">
                  <MessageCircle className="size-4.5" />
                </a>
              ) : null}
            </div>
          </div>

          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-saffron">Visit</p>
            <ul className="mt-4 space-y-3 text-[14px]">
              {s.addressLine ? (
                <li className="flex gap-2.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-ivory/40" />
                  <span>
                    {s.addressLine}, {s.city} {s.pincode}
                  </span>
                </li>
              ) : null}
              {phones.map((p) => (
                <li key={p} className="flex gap-2.5">
                  <Phone className="mt-0.5 size-4 shrink-0 text-ivory/40" />
                  <a href={telHref(p)} className="inline-block py-1 transition-colors hover:text-ivory">
                    +91 {p.slice(0, 5)} {p.slice(5)}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[12px] font-bold uppercase tracking-[0.18em] text-saffron">Hours</p>
            <p className="mt-2 text-[14px]">
              {sameEveryDay ? `Every day · ${fmt12(hours[0].open)} – ${fmt12(hours[0].close)}` : hours.map((h) => `${DAY_NAMES[h.day].slice(0, 3)} ${h.closed ? "closed" : `${fmt12(h.open)}–${fmt12(h.close)}`}`).join(" · ")}
            </p>
          </div>

          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-saffron">Menu</p>
            <ul className="mt-4 grid grid-cols-1 gap-0.5 text-[14px]">
              {categories.slice(0, 8).map((c) => (
                <li key={c.slug}>
                  <Link href={`/menu#${c.slug}`} className="inline-block py-1 transition-colors hover:text-ivory">
                    {c.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/menu" className="inline-block py-1 font-semibold text-ivory transition-colors hover:text-saffron">
                  Full menu →
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-saffron">Quick links</p>
            <ul className="mt-4 space-y-0.5 text-[14px]">
              <li><Link href="/menu" className="inline-block py-1 transition-colors hover:text-ivory">Order online</Link></li>
              <li><Link href="/reserve" className="inline-block py-1 transition-colors hover:text-ivory">Reserve a table</Link></li>
              <li><Link href="/stay" className="inline-block py-1 transition-colors hover:text-ivory">Students&rsquo; mess & PG</Link></li>
              <li><Link href="/gallery" className="inline-block py-1 transition-colors hover:text-ivory">Gallery</Link></li>
              <li><Link href="/#visit" className="inline-block py-1 transition-colors hover:text-ivory">Contact & directions</Link></li>
              <li><Link href="/account" className="inline-block py-1 transition-colors hover:text-ivory">My account</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-ivory/10 pt-6 text-[12.5px] text-ivory/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {s.legalName || s.brandName}. All rights reserved.
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {s.fssaiNumber ? <span>FSSAI Reg. No. {s.fssaiNumber}</span> : null}
            {s.gstin ? <span>GSTIN {s.gstin}</span> : null}
            <Link href="/admin/login" className="inline-block py-1 hover:text-ivory">Owner login</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
