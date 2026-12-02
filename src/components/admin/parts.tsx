import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back ? (
          <Link href={back.href} className="mb-1 inline-block text-[13px] font-semibold text-muted hover:text-ink">
            ← {back.label}
          </Link>
        ) : null}
        <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[32px]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[14px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Stat({ label, value, sub, tone, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "warn" | "bad" | "good"; href?: string }) {
  const body = (
    <>
      <p className="text-[12.5px] font-semibold text-muted">{label}</p>
      <p className={cx("mt-1.5 text-[26px] font-extrabold tracking-tight tabular-nums", tone === "bad" && "text-danger", tone === "warn" && "text-[#8a5a12]", tone === "good" && "text-leaf")}>{value}</p>
      {sub ? <p className="mt-0.5 text-[12.5px] text-muted">{sub}</p> : null}
    </>
  );
  const cls = "block rounded-2xl border border-line bg-paper p-4 sm:p-5";
  return href ? (
    <Link href={href} className={cx(cls, "transition hover:border-ink/25")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Panel({ title, action, children, className, padded = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={cx("rounded-2xl border border-line bg-paper", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-bold tracking-tight">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

/** Responsive table: scrolls horizontally on phones instead of squashing. */
export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-[14px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] font-semibold uppercase tracking-wide text-muted">
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-4 py-2.5 font-semibold first:pl-5 last:pr-5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
export const td = "px-4 py-3 align-middle first:pl-5 last:pr-5";

export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <div className="scrollbar-none -mx-1 mb-5 flex gap-1 overflow-x-auto px-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cx("shrink-0 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition", active === t.key ? "bg-ink text-ivory" : "bg-paper text-ink-soft ring-1 ring-line hover:bg-cream")}
        >
          {t.label}
          {t.count !== undefined ? <span className="ml-1.5 opacity-70 tabular-nums">{t.count}</span> : null}
        </Link>
      ))}
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return <div className={cx("rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed", tone === "warn" ? "bg-saffron-soft text-[#7a4f0f]" : "bg-cream text-ink-soft")}>{children}</div>;
}
