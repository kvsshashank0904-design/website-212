"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  ReceiptText,
  UtensilsCrossed,
  Boxes,
  Wallet,
  LineChart,
  Users,
  CalendarCheck,
  Soup,
  BedDouble,
  Images,
  Star,
  CalendarClock,
  Inbox,
  Settings,
  ScrollText,
  Menu as MenuIcon,
  X,
  LogOut,
  ExternalLink,
  ChefHat,
  ShoppingCart,
  Banknote,
  CreditCard,
  Contact,
  BarChart3,
  Bell,
} from "lucide-react";
import { cx } from "@/components/ui";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; staff?: boolean; badgeKey?: string };
const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard, staff: true },
      { href: "/admin/notifications", label: "Alerts", icon: Bell, staff: true, badgeKey: "notifications" },
    ],
  },
  {
    title: "Restaurant",
    items: [
      { href: "/admin/orders", label: "Orders", icon: ReceiptText, staff: true, badgeKey: "orders" },
      { href: "/admin/kitchen", label: "Kitchen display", icon: ChefHat, staff: true },
      { href: "/admin/menu", label: "Menu", icon: UtensilsCrossed, staff: true },
      { href: "/admin/bookings", label: "Bookings", icon: CalendarClock, staff: true, badgeKey: "bookings" },
    ],
  },
  {
    title: "Stock",
    items: [
      { href: "/admin/inventory", label: "Inventory", icon: Boxes, badgeKey: "lowStock" },
      { href: "/admin/purchases", label: "Purchases", icon: ShoppingCart },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/admin/staff", label: "Staff", icon: Users },
      { href: "/admin/attendance", label: "Attendance", icon: CalendarCheck, staff: true },
      { href: "/admin/payroll", label: "Payroll", icon: Banknote },
    ],
  },
  {
    title: "Mess & PG",
    items: [
      { href: "/admin/mess", label: "Mess management", icon: Soup, staff: true, badgeKey: "mess" },
      { href: "/admin/pg", label: "PG management", icon: BedDouble, badgeKey: "pg" },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/admin/payments", label: "Payments", icon: CreditCard },
      { href: "/admin/expenses", label: "Expenses", icon: Wallet },
      { href: "/admin/finance", label: "Revenue & profit", icon: LineChart },
      { href: "/admin/reports", label: "Reports", icon: BarChart3 },
      { href: "/admin/customers", label: "Customers", icon: Contact },
    ],
  },
  {
    title: "Website",
    items: [
      { href: "/admin/gallery", label: "Gallery & photos", icon: Images },
      { href: "/admin/reviews", label: "Google reviews", icon: Star },
      { href: "/admin/messages", label: "Messages", icon: Inbox, badgeKey: "messages" },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/audit", label: "Activity log", icon: ScrollText },
    ],
  },
];

export function AdminShell({
  user,
  badges,
  logout,
  children,
}: {
  user: { name: string; role: string };
  badges: Record<string, number>;
  logout: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  const isAdmin = user.role === "ADMIN";

  const nav = (
    <nav className="flex-1 space-y-3.5 overflow-y-auto px-3 pb-4" aria-label="Dashboard">
      {SECTIONS.map((sec) => {
        const items = sec.items.filter((i) => isAdmin || i.staff);
        if (!items.length) return null;
        return (
          <div key={sec.title || "top"}>
            {sec.title ? <p className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted/80">{sec.title}</p> : null}
            <ul className="space-y-0.5">
              {items.map((i) => {
                const active = i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href);
                const badge = i.badgeKey ? badges[i.badgeKey] : 0;
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      className={cx(
                        "flex items-center gap-3 rounded-xl px-3 py-[7px] text-[14px] font-medium transition",
                        active ? "bg-ink text-ivory" : "text-ink-soft hover:bg-cream",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <i.icon className={cx("size-[18px]", active ? "text-saffron" : "text-muted")} />
                      <span className="flex-1">{i.label}</span>
                      {badge ? <span className={cx("rounded-full px-1.5 text-[11px] font-bold tabular-nums", active ? "bg-terracotta text-white" : "bg-terracotta-soft text-terracotta-deep")}>{badge}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/admin" className="flex items-center gap-2.5 px-5 py-4">
      <Image src="/brand/logo.webp" alt="" width={36} height={36} />
      <span className="leading-tight">
        <span className="display block text-xl">BK&rsquo;s Kitchen</span>
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">Owner dashboard</span>
      </span>
    </Link>
  );

  const footer = (
    <div className="border-t border-line p-3">
      <Link href="/" target="_blank" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-ink-soft hover:bg-cream">
        <ExternalLink className="size-4 text-muted" /> View website
      </Link>
      <form action={logout}>
        <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-ink-soft hover:bg-cream">
          <LogOut className="size-4 text-muted" /> Sign out <span className="ml-auto truncate text-[12px] text-muted">{user.name}</span>
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-dvh bg-ivory lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-paper lg:flex">
        {brand}
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-paper/90 px-3 backdrop-blur lg:hidden">
        <button type="button" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-xl hover:bg-cream" aria-label="Open menu">
          <MenuIcon className="size-5" />
        </button>
        <span className="display text-xl">BK&rsquo;s Dashboard</span>
        <Image src="/brand/logo.webp" alt="" width={32} height={32} className="mr-1" />
      </div>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[84%] max-w-xs flex-col bg-paper shadow-lift">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button type="button" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-xl hover:bg-cream" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      ) : null}

      <main className="min-w-0 px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pt-8">{children}</main>
    </div>
  );
}
