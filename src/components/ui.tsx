// Small, dependency-free UI primitives shared by the public site and the dashboard.
import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = clsx;

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";
const variants: Record<Variant, string> = {
  primary: "bg-terracotta text-white hover:bg-terracotta-deep shadow-[0_8px_20px_-10px_rgb(192_84_42/0.7)]",
  secondary: "bg-paper text-ink border border-line hover:border-ink/30 hover:bg-white",
  ghost: "text-ink-soft hover:bg-cream",
  danger: "bg-danger-soft text-danger hover:bg-danger hover:text-white",
  dark: "bg-ink text-ivory hover:bg-ink-soft",
};
const sizes = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-full",
};

export function buttonClass(variant: Variant = "primary", size: keyof typeof sizes = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center font-semibold whitespace-nowrap transition-[background,color,box-shadow,transform,border-color] duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
    variants[variant],
    sizes[size],
    extra,
  );
}

export function Button({ variant = "primary", size = "md", className, ...props }: ComponentProps<"button"> & { variant?: Variant; size?: keyof typeof sizes }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function LinkButton({ variant = "primary", size = "md", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: keyof typeof sizes }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

const fieldBase =
  "w-full rounded-xl border border-line bg-paper px-3.5 text-[15px] text-ink placeholder:text-muted/70 transition focus:border-terracotta focus:outline-none focus:ring-4 focus:ring-terracotta/10 disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(fieldBase, "h-11", className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(fieldBase, "py-2.5 min-h-24", className)} {...props} />;
}
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cx(fieldBase, "h-11 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2375685b%22 stroke-width=%222.5%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:12px] bg-[right_14px_center] bg-no-repeat pr-9", className)} {...props}>
      {children}
    </select>
  );
}

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-soft">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[12.5px] font-medium text-danger">{error}</span> : hint ? <span className="mt-1 block text-[12.5px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function Checkbox({ label, className, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cx("inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-ink-soft", className)}>
      <input type="checkbox" className="size-4.5 accent-terracotta" {...props} />
      {label}
    </label>
  );
}

type Tone = "neutral" | "green" | "amber" | "red" | "blue" | "terracotta";
const tones: Record<Tone, string> = {
  neutral: "bg-cream text-ink-soft",
  green: "bg-leaf-soft text-leaf",
  amber: "bg-saffron-soft text-[#8a5a12]",
  red: "bg-danger-soft text-danger",
  blue: "bg-[#e3ecf6] text-[#2f5d8a]",
  terracotta: "bg-terracotta-soft text-terracotta-deep",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function Card({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div className={cx("rounded-2xl border border-line bg-paper", className)} {...props}>
      {children}
    </div>
  );
}

export function DietMark({ diet, className }: { diet: "VEG" | "EGG" | "NON_VEG"; className?: string }) {
  const color = diet === "VEG" ? "text-leaf" : diet === "EGG" ? "text-egg" : "text-danger";
  const label = diet === "VEG" ? "Vegetarian" : diet === "EGG" ? "Contains egg" : "Non-vegetarian";
  return <span role="img" aria-label={label} title={label} className={cx("diet-mark", color, className)} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-sand bg-paper/60 px-6 py-12 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
