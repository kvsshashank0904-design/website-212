import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Panel } from "@/components/admin/parts";
import { Badge, EmptyState } from "@/components/ui";

export const metadata = { title: "Activity log" };

const ENTITIES = ["MenuItem", "MenuCategory", "Order", "InventoryItem", "Expense", "Attendance", "Worker", "WorkerLog", "SalaryPayment", "MessMember", "MessPayment", "PgResident", "PgPayment", "PgRoom", "GalleryImage", "Booking", "Settings", "User"];
const PAGE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string; page?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = sp.entity ? { entity: sp.entity } : {};
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { user: { select: { name: true } } } }),
    db.auditLog.count({ where }),
  ]);
  const fmt = (v: unknown) => {
    if (!v || typeof v !== "object") return null;
    const entries = Object.entries(v as Record<string, unknown>).slice(0, 8);
    return entries.length ? entries.map(([k, x]) => `${k}: ${typeof x === "object" ? JSON.stringify(x) : String(x)}`).join(" · ") : null;
  };

  return (
    <>
      <PageHeader title="Activity log" description="Who changed what, and when — menu, prices, stock, expenses, attendance, staff, mess, PG, payments and settings. Only the owner can see this." />
      <form className="mb-4 flex gap-2">
        <select name="entity" defaultValue={sp.entity ?? ""} className="h-9 rounded-xl border border-line bg-paper px-3 text-[13px]">
          <option value="">Everything</option>
          {ENTITIES.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <button className="h-9 rounded-xl bg-ink px-4 text-[13px] font-semibold text-ivory">Filter</button>
      </form>
      <Panel padded={false}>
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Nothing logged yet" />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              const b = fmt(r.before);
              const a = fmt(r.after);
              return (
                <li key={r.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-[14px]">
                    <Badge tone={r.action === "delete" ? "red" : r.action === "create" ? "green" : r.action === "payment" ? "blue" : "neutral"}>{r.action}</Badge>
                    <span className="font-semibold">{r.user?.name ?? "System"}</span>
                    <span className="text-ink-soft">{r.summary ?? `${r.action} ${r.entity}`}</span>
                    <span className="ml-auto text-[12px] text-muted">{fmtDateTime(r.createdAt)}</span>
                  </div>
                  {b || a ? (
                    <div className="mt-1.5 space-y-0.5 break-words text-[12px] text-muted">
                      {b ? <p><span className="font-semibold text-danger/80">before</span> {b}</p> : null}
                      {a ? <p><span className="font-semibold text-leaf">after</span> {a}</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {total > PAGE ? (
        <div className="mt-4 flex justify-between text-[13px] font-semibold">
          {page > 1 ? <a href={`?${new URLSearchParams({ ...(sp.entity ? { entity: sp.entity } : {}), page: String(page - 1) })}`}>← Newer</a> : <span />}
          <span className="text-muted">Page {page} of {Math.ceil(total / PAGE)}</span>
          {page * PAGE < total ? <a href={`?${new URLSearchParams({ ...(sp.entity ? { entity: sp.entity } : {}), page: String(page + 1) })}`}>Older →</a> : <span />}
        </div>
      ) : null}
    </>
  );
}
