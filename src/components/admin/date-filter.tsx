"use client";

import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { addDays, monthStart, todayISO } from "@/lib/format";
import { Input, cx } from "@/components/ui";

/** Date range + optional search, synced to the URL (one row, above the content). */
export function DateFilter({ from, to, extra = {}, search, searchPlaceholder, children }: { from: string; to: string; extra?: Record<string, string>; search?: string; searchPlaceholder?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(search ?? "");
  const go = (f: string, t: string, query = q) => {
    const p = new URLSearchParams({ ...extra, from: f, to: t });
    if (query.trim()) p.set("q", query.trim());
    else p.delete("q");
    router.push(`${pathname}?${p.toString()}`);
  };
  const today = todayISO();
  const presets: [string, string, string][] = [
    ["Today", today, today],
    ["7 days", addDays(today, -6), today],
    ["30 days", addDays(today, -29), today],
    ["This month", monthStart(today), today],
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1 rounded-xl bg-paper p-1 ring-1 ring-line">
        {presets.map(([l, f, t]) => (
          <button key={l} type="button" onClick={() => go(f, t)} className={cx("rounded-lg px-3 py-1.5 text-[13px] font-semibold", from === f && to === t ? "bg-ink text-ivory" : "text-ink-soft hover:bg-cream")}>
            {l}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <Input type="date" value={from} max={to} onChange={(e) => e.target.value && go(e.target.value, to)} className="h-9 w-[150px] text-[13px]" aria-label="From date" />
        <span className="text-muted">–</span>
        <Input type="date" value={to} min={from} onChange={(e) => e.target.value && go(from, e.target.value)} className="h-9 w-[150px] text-[13px]" aria-label="To date" />
      </div>
      {searchPlaceholder !== undefined ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(from, to);
          }}
          className="relative"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="h-9 w-56 pl-9 text-[13px]" aria-label="Search" />
        </form>
      ) : null}
      {children}
    </div>
  );
}
