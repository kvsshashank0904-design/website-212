import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | typeof db;

/** JSON-safe snapshot: Decimals → numbers, Dates → ISO, bytes dropped. */
function snap(v: unknown): Prisma.InputJsonValue | undefined {
  if (v === undefined || v === null) return undefined;
  return JSON.parse(
    JSON.stringify(v, (_k, val) => {
      if (val && typeof val === "object" && "d" in val && "e" in val && "s" in val) return Number(val.toString()); // Decimal
      if (val instanceof Uint8Array) return undefined;
      return val;
    }),
  );
}

export async function audit(
  tx: Tx,
  args: { userId: string | null; action: string; entity: string; entityId?: string | null; summary?: string; before?: unknown; after?: unknown },
) {
  await tx.auditLog.create({
    data: {
      userId: args.userId,
      action: args.action,
      entity: args.entity,
      entityId: args.entityId ?? null,
      summary: args.summary?.slice(0, 500),
      before: snap(args.before),
      after: snap(args.after),
    },
  });
}

/** Only the fields that changed, for compact audit entries. */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of Object.keys(after)) {
    const bv = before[k];
    const av = after[k as keyof T];
    const norm = (x: unknown) => (x && typeof x === "object" && "toString" in x && !(x instanceof Date) && !Array.isArray(x) ? x.toString() : JSON.stringify(x));
    if (norm(bv) !== norm(av)) {
      b[k] = bv;
      a[k] = av;
    }
  }
  return { before: b, after: a, changed: Object.keys(a).length > 0 };
}
