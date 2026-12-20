"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu as MenuIcon, X, Phone, UserRound } from "lucide-react";
import { CartButton } from "./cart";
import { cx, buttonClass } from "@/components/ui";

const NAV = [
  { href: "/menu", label: "Menu" },
  { href: "/#story", label: "Our story" },
  { href: "/stay", label: "Mess & PG" },
  { href: "/gallery", label: "Gallery" },
  { href: "/#visit", label: "Visit" },
];

export function Header({ phone, user, bookingEnabled }: { phone: string | null; user: { name: string; role: string } | null; bookingEnabled: boolean }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header className={cx("fixed inset-x-0 top-0 z-50 transition-[background,box-shadow,backdrop-filter] duration-300", scrolled || open ? "bg-ivory/85 shadow-[0_1px_0_rgb(43_33_24/0.06)] backdrop-blur-xl" : "bg-transparent")}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="BK's Kitchen home">
          <Image src="/brand/logo.webp" alt="" width={44} height={44} className="size-10 sm:size-11" priority />
          <span className="whitespace-nowrap leading-none">
            <span className="display block text-[22px] sm:text-2xl">BK&rsquo;s Kitchen</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Dharwad · Since 1993</span>
          </span>
        </Link>

        <nav className="ml-auto hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={pathname === n.href ? "page" : undefined}
              className={cx("rounded-full px-3.5 py-2 text-[14px] font-medium transition-colors duration-200 hover:bg-cream", pathname === n.href ? "bg-terracotta-soft text-terracotta-deep" : "text-ink-soft")}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 lg:ml-3">
          {bookingEnabled ? (
            <span className="hidden md:contents">
              <Link href="/reserve" className={buttonClass("secondary", "md", "rounded-full")}>
                Reserve
              </Link>
            </span>
          ) : null}
          <span className="hidden sm:contents">
            <Link href="/menu" className={buttonClass("primary", "md", "rounded-full")}>
              Order online
            </Link>
          </span>
          <Link
            href={user ? (user.role === "CUSTOMER" ? "/account" : "/admin") : "/login"}
            className="grid size-10 place-items-center rounded-full text-ink hover:bg-cream"
            aria-label={user ? "Your account" : "Sign in"}
            title={user ? user.name : "Sign in"}
          >
            <UserRound className="size-5" strokeWidth={1.8} />
          </Link>
          <CartButton />
          <button type="button" className="grid size-10 place-items-center rounded-full hover:bg-cream lg:hidden" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Menu">
            {open ? <X className="size-5" /> : <MenuIcon className="size-5" />}
          </button>
        </div>
      </div>

      {/* Mobile sheet */}
      <div className={cx("overflow-hidden transition-[max-height,opacity] duration-500 lg:hidden", open ? "max-h-[85dvh] opacity-100" : "max-h-0 opacity-0")}>
        <nav className="mx-4 mb-4 rounded-3xl border border-line bg-paper p-3 shadow-soft" aria-label="Mobile">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="display block rounded-2xl px-4 py-3 text-3xl text-ink hover:bg-cream">
              {n.label}
            </Link>
          ))}
          <div className="mt-2 grid grid-cols-2 gap-2 p-1">
            <Link href="/menu" className={buttonClass("primary", "lg")}>
              Order online
            </Link>
            {bookingEnabled ? (
              <Link href="/reserve" className={buttonClass("secondary", "lg")}>
                Reserve a table
              </Link>
            ) : phone ? (
              <a href={`tel:+91${phone}`} className={buttonClass("secondary", "lg")}>
                <Phone className="size-4" /> Call
              </a>
            ) : null}
          </div>
        </nav>
      </div>
    </header>
  );
}
