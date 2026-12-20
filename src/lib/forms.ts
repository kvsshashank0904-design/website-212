import { z } from "zod";

export type ActionResult = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** Small non-sensitive payload for the client (e.g. a confirmation reference). */
  data?: Record<string, string | number | null>;
  /** bumps on every success so client forms can reset */
  nonce?: number;
};

export const initialResult: ActionResult = { ok: false };

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export const f = {
  str: (max = 200, label = "This field") =>
    z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.string({ error: `${label} is required` }).min(1, `${label} is required`).max(max, `Keep it under ${max} characters`)),
  optStr: (max = 2000) =>
    z.preprocess(emptyToUndef, z.string().trim().max(max, `Keep it under ${max} characters`).optional()).transform((v) => v ?? null),
  email: () => z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.email("Enter a valid email").max(160)),
  optEmail: () => z.preprocess(emptyToUndef, z.email("Enter a valid email").max(160).optional()).transform((v) => v?.toLowerCase() ?? null),
  phone: (label = "Phone") =>
    z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/[\s-]/g, "") : v),
      z.string({ error: `${label} is required` }).regex(/^(\+?91)?[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
    ).transform((v) => v.slice(-10)),
  optPhone: () =>
    z.preprocess(
      (v) => (typeof v === "string" ? (v.replace(/[\s-]/g, "") || undefined) : v),
      z.string().regex(/^(\+?91)?[6-9]\d{9}$/, "Enter a valid 10-digit mobile number").optional(),
    ).transform((v) => (v ? v.slice(-10) : null)),
  money: (label = "Amount") =>
    z.preprocess(emptyToUndef, z.coerce.number({ error: `${label} is required` }).min(0, `${label} can't be negative`).max(10_000_000, `${label} looks too large`)).transform((n) => Math.round(n * 100) / 100),
  positiveMoney: (label = "Amount") =>
    z.preprocess(emptyToUndef, z.coerce.number({ error: `${label} is required` }).positive(`${label} must be more than 0`).max(10_000_000, `${label} looks too large`)).transform((n) => Math.round(n * 100) / 100),
  optMoney: () =>
    z.preprocess(emptyToUndef, z.coerce.number().min(0).max(10_000_000).optional()).transform((n) => (n === undefined ? null : Math.round(n * 100) / 100)),
  qty: (label = "Quantity") => z.preprocess(emptyToUndef, z.coerce.number({ error: `${label} is required` }).min(0).max(1_000_000)).transform((n) => Math.round(n * 1000) / 1000),
  int: (min = 0, max = 100000, label = "Number") => z.preprocess(emptyToUndef, z.coerce.number({ error: `${label} is required` }).int().min(min).max(max)),
  optInt: (min = 0, max = 100000) => z.preprocess(emptyToUndef, z.coerce.number().int().min(min).max(max).optional()).transform((v) => v ?? null),
  date: (label = "Date") => z.string({ error: `${label} is required` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`),
  optDate: () => z.preprocess(emptyToUndef, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()).transform((v) => v ?? null),
  time: () => z.preprocess(emptyToUndef, z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM").optional()).transform((v) => v ?? null),
  bool: () => z.preprocess((v) => v === "on" || v === "true" || v === true || v === "1", z.boolean()),
  id: () => z.string().min(1).max(40).regex(/^[a-z0-9]+$/i, "Invalid id"),
  optId: () => z.preprocess(emptyToUndef, z.string().max(40).regex(/^[a-z0-9]+$/i).optional()).transform((v) => v ?? null),
  list: (max = 20) =>
    z.preprocess(
      (v) => (typeof v === "string" ? v.split(",") : Array.isArray(v) ? v : []),
      z.array(z.string()).transform((a) => [...new Set(a.map((s) => s.trim()).filter(Boolean).map((s) => s.slice(0, 40)))].slice(0, max)),
    ),
};

/** FormData → plain object (repeated keys become arrays; File fields skipped). */
export function formToObject(form: FormData) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const vals = form.getAll(key).filter((v) => typeof v === "string");
    if (vals.length === 0) continue;
    out[key] = vals.length > 1 ? vals : vals[0];
  }
  return out;
}

export function parseForm<T extends z.ZodType>(schema: T, form: FormData): { data: z.infer<T>; error?: undefined } | { data?: undefined; error: ActionResult } {
  const res = schema.safeParse(formToObject(form));
  if (res.success) return { data: res.data };
  const errors: Record<string, string> = {};
  for (const issue of res.error.issues) {
    const k = String(issue.path[0] ?? "form");
    if (!errors[k]) errors[k] = issue.message;
  }
  return { error: { ok: false, message: "Please check the highlighted fields.", errors } };
}

export const ok = (message: string): ActionResult => ({ ok: true, message, nonce: Date.now() });
export const fail = (message: string): ActionResult => ({ ok: false, message });
