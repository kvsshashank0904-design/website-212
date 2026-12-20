import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fmtDay, istDateOf, dateOnly, rupees, toNum, todayISO } from "@/lib/format";
import { describe } from "@/lib/mess";
import { ORDER_STATUS, MESS_STATE } from "@/lib/labels";
import { PageHeader, Panel, Table, td, Note } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";

export const metadata = { title: "Customers" };

const norm = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-10);

type C = { phone: string; name: string; orders: number; spent: number; lastOrder: Date | null; mess: string | null; pg: string | null; bookings: number; last: Date };

/** Owner-only: one row per mobile number across restaurant orders, mess, PG and bookings. */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; phone?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayISO();

  if (sp.phone && /^\d{10}$/.test(sp.phone)) return <CustomerDetail phone={sp.phone} today={today} />;

  const [orders, members, subs, residents, bookings] = await Promise.all([
    db.order.groupBy({ by: ["customerPhone", "customerName"], where: { status: { not: "CANCELLED" } }, _count: true, _sum: { total: true, refundAmount: true }, _max: { createdAt: true } }),
    db.messMember.findMany({ select: { phone: true, name: true, createdAt: true } }),
    db.messSubscription.findMany({ where: { status: { not: "CANCELLED" } }, select: { status: true, startDate: true, endDate: true, totalFee: true, member: { select: { phone: true } }, payments: { select: { type: true, amount: true } } } }),
    db.pgResident.findMany({ select: { phone: true, name: true, status: true, createdAt: true } }),
    db.booking.groupBy({ by: ["phone", "name"], _count: true, _max: { createdAt: true } }),
  ]);
  const map = new Map<string, C>();
  const get = (phone: string, name: string, at: Date) => {
    const k = norm(phone);
    if (k.length !== 10) return null;
    const c = map.get(k) ?? { phone: k, name, orders: 0, spent: 0, lastOrder: null, mess: null, pg: null, bookings: 0, last: at };
    if (at > c.last) {
      c.last = at;
      c.name = name;
    }
    map.set(k, c);
    return c;
  };
  for (const o of orders) {
    const c = get(o.customerPhone, o.customerName, o._max.createdAt!);
    if (!c) continue;
    c.orders += o._count;
    c.spent += toNum(o._sum.total) - toNum(o._sum.refundAmount);
    c.lastOrder = !c.lastOrder || o._max.createdAt! > c.lastOrder ? o._max.createdAt : c.lastOrder;
  }
  for (const m of members) get(m.phone, m.name, m.createdAt);
  for (const sub of subs) {
    const c = map.get(norm(sub.member.phone));
    if (!c) continue;
    const st = describe(sub, today).effective;
    if (c.mess !== "ACTIVE") c.mess = st;
  }
  for (const r of residents) {
    const c = get(r.phone, r.name, r.createdAt);
    if (c && c.pg !== "ACTIVE") c.pg = r.status;
  }
  for (const b of bookings) {
    const c = get(b.phone, b.name, b._max.createdAt!);
    if (c) c.bookings += b._count;
  }
  const q = sp.q?.trim().toLowerCase();
  const list = [...map.values()].filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q.replace(/\D/g, "") || "~")).sort((a, b) => b.last.getTime() - a.last.getTime());

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has ordered, joined the mess, stayed at the PG or booked a table — grouped by mobile number. Visible to the owner only." />
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name or mobile" className="h-9 w-72 rounded-xl border border-line bg-paper px-3 text-[13px]" />
        <button className="h-9 rounded-xl bg-ink px-4 text-[13px] font-semibold text-ivory">Search</button>
      </form>
      <Panel padded={false}>
        {list.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No customers found" />
          </div>
        ) : (
          <Table head={["Customer", "Orders", "Spent (net)", "Last order", "Mess", "PG", "Bookings", ""]}>
            {list.slice(0, 500).map((c) => (
              <tr key={c.phone} className="hover:bg-cream/40">
                <td className={td}>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-[12px] text-muted">{c.phone}</p>
                </td>
                <td className={`${td} tabular-nums`}>{c.orders || "—"}</td>
                <td className={`${td} tabular-nums`}>{c.spent ? rupees(c.spent) : "—"}</td>
                <td className={`${td} text-[13px] text-ink-soft`}>{c.lastOrder ? fmtDay(dateOnly(istDateOf(c.lastOrder)), { day: "numeric", month: "short", year: "2-digit" }) : "—"}</td>
                <td className={td}>{c.mess ? <Badge tone={MESS_STATE[c.mess].tone}>{MESS_STATE[c.mess].label}</Badge> : "—"}</td>
                <td className={td}>{c.pg ? <Badge tone={c.pg === "ACTIVE" ? "green" : c.pg === "RESERVED" ? "blue" : "neutral"}>{c.pg.toLowerCase()}</Badge> : "—"}</td>
                <td className={`${td} tabular-nums`}>{c.bookings || "—"}</td>
                <td className={td}>
                  <Link href={`/admin/customers?phone=${c.phone}`} className="text-[13px] font-semibold text-terracotta hover:underline">
                    History
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}

async function CustomerDetail({ phone, today }: { phone: string; today: string }) {
  const like = { endsWith: phone };
  const [orders, subs, residents, bookings] = await Promise.all([
    db.order.findMany({ where: { customerPhone: like }, orderBy: { createdAt: "desc" }, take: 100, include: { items: { select: { name: true, quantity: true } } } }),
    db.messSubscription.findMany({ where: { member: { phone: like } }, orderBy: { startDate: "desc" }, include: { payments: { select: { type: true, amount: true } }, member: { select: { name: true } } } }),
    db.pgResident.findMany({ where: { phone: like }, include: { bed: { include: { room: { select: { number: true } } } } } }),
    db.booking.findMany({ where: { phone: like }, orderBy: { date: "desc" }, take: 20 }),
  ]);
  const name = orders[0]?.customerName ?? subs[0]?.member.name ?? residents[0]?.name ?? bookings[0]?.name ?? phone;
  const favourites = new Map<string, number>();
  for (const o of orders) if (o.status !== "CANCELLED") for (const i of o.items) favourites.set(i.name, (favourites.get(i.name) ?? 0) + i.quantity);
  return (
    <>
      <PageHeader back={{ href: "/admin/customers", label: "Customers" }} title={name} description={phone} actions={<a href={`tel:${phone}`} className={buttonClass("secondary")}>Call</a>} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={`Orders (${orders.length})`} padded={false}>
          {orders.length === 0 ? (
            <p className="px-5 py-6 text-[13.5px] text-muted">No orders.</p>
          ) : (
            <Table head={["Order", "Date", "Items", "Status", "Total"]}>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className={td}><Link href={`/admin/orders/${o.id}`} className="font-bold text-terracotta">#{o.number}</Link></td>
                  <td className={`${td} text-[13px]`}>{fmtDay(dateOnly(istDateOf(o.createdAt)), { day: "numeric", month: "short", year: "2-digit" })}</td>
                  <td className={`${td} text-[13px] text-ink-soft`}>{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</td>
                  <td className={td}><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge></td>
                  <td className={`${td} text-right tabular-nums`}>{rupees(o.total)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <div className="space-y-6">
          {favourites.size ? (
            <Panel title="Usually orders">
              <p className="text-[14px]">{[...favourites].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, q]) => `${n} (${q})`).join(" · ")}</p>
            </Panel>
          ) : null}
          <Panel title="Mess" padded={false}>
            {subs.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">No mess plans.</p>
            ) : (
              <ul className="divide-y divide-line text-[13.5px]">
                {subs.map((x) => {
                  const d = describe(x, today);
                  return (
                    <li key={x.id} className="flex items-center justify-between gap-2 px-5 py-2.5">
                      <Link href={`/admin/mess/subscriptions/${x.id}`} className="font-mono font-semibold text-terracotta">{x.code}</Link>
                      <span className="text-muted">{x.planName}</span>
                      <Badge tone={MESS_STATE[d.effective].tone}>{MESS_STATE[d.effective].label}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="PG">
            {residents.length === 0 ? <p className="text-[13.5px] text-muted">Not a PG resident.</p> : residents.map((r) => <p key={r.id} className="text-[14px]">{r.status.toLowerCase()} · {r.bed ? `room ${r.bed.room.number}` : "no bed"} · since {fmtDay(r.joinedOn)}</p>)}
          </Panel>
          {bookings.length ? (
            <Panel title="Table bookings">
              {bookings.map((b) => <p key={b.id} className="text-[13.5px]">{fmtDay(b.date)} {b.time} · {b.partySize} guests · {b.status.toLowerCase()}</p>)}
            </Panel>
          ) : null}
          <Note>Customer details are personal data — use them only to serve this customer.</Note>
        </div>
      </div>
    </>
  );
}
