import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, istDateOf, istRange, rupees, toNum, todayISO } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/labels";
import { describe } from "@/lib/mess";
import { PageHeader, Panel, Stat, Table, Tabs, td, Note } from "@/components/admin/parts";
import { DateFilter } from "@/components/admin/date-filter";
import { Badge, EmptyState, cx } from "@/components/ui";

export const metadata = { title: "Payments" };

type Row = { key: string; date: string; module: string; party: string; detail: string; method: string; reference: string | null; amount: number; href: string };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; view?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = todayISO();
  const view = sp.view === "pending" ? "pending" : "ledger";
  const from = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : today;
  const to = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) && sp.to >= from ? sp.to : from > today ? from : today;
  const [s, e] = istRange(from, to);
  const dr = { gte: dateOnly(from), lte: dateOnly(to) };

  const tabs = (
    <Tabs
      active={view}
      tabs={[
        { key: "ledger", label: "Money in & out", href: `/admin/payments?from=${from}&to=${to}` },
        { key: "pending", label: "Pending & dues", href: `/admin/payments?view=pending` },
      ]}
    />
  );

  if (view === "pending") {
    const [unpaidOrders, subs, residents, salaryPending] = await Promise.all([
      db.order.findMany({ where: { paymentStatus: "UNPAID", status: { notIn: ["CANCELLED"] } }, orderBy: { createdAt: "asc" }, take: 200, select: { id: true, number: true, customerName: true, customerPhone: true, total: true, status: true, createdAt: true } }),
      db.messSubscription.findMany({ where: { status: { in: ["PENDING", "ACTIVE"] } }, include: { member: { select: { name: true, phone: true } }, payments: { select: { type: true, amount: true } } } }),
      db.pgResident.findMany({ where: { status: "ACTIVE" }, select: { id: true, name: true, phone: true, rent: true, deposit: true, payments: { select: { type: true, amount: true, forMonth: true } } } }),
      db.salaryPayment.findMany({ where: { status: { in: ["PENDING", "PARTIAL"] } }, include: { worker: { select: { id: true, name: true } } }, orderBy: { periodStart: "desc" } }),
    ]);
    const messDues = subs.map((x) => ({ x, d: describe(x, today) })).filter((r) => r.d.pending > 0);
    const month = `${today.slice(0, 7)}-01`;
    const pgDues = residents
      .map((r) => {
        const rentPaid = r.payments.filter((p) => p.type === "RENT" && p.forMonth && p.forMonth.toISOString().slice(0, 10) === month).reduce((t, p) => t + toNum(p.amount), 0);
        const dep = r.payments.filter((p) => p.type === "DEPOSIT").reduce((t, p) => t + toNum(p.amount), 0) - r.payments.filter((p) => p.type === "DEPOSIT_REFUND").reduce((t, p) => t + toNum(p.amount), 0);
        return { r, rent: Math.max(0, toNum(r.rent) - rentPaid), advance: Math.max(0, toNum(r.deposit) - dep) };
      })
      .filter((x) => x.rent > 0 || x.advance > 0);
    const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
    return (
      <>
        <PageHeader title="Payments" description="Everything owed to the business right now. Nothing is marked paid automatically — payments are recorded by staff when money is received." />
        {tabs}
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Unpaid orders" value={rupees(sum(unpaidOrders.map((o) => toNum(o.total))))} sub={`${unpaidOrders.length} orders`} tone={unpaidOrders.length ? "warn" : "good"} />
          <Stat label="Mess dues" value={rupees(sum(messDues.map((m) => m.d.pending)))} sub={`${messDues.length} subscriptions`} />
          <Stat label="PG rent this month" value={rupees(sum(pgDues.map((p) => p.rent)))} sub={`${pgDues.filter((p) => p.rent).length} residents`} />
          <Stat label="PG advances due" value={rupees(sum(pgDues.map((p) => p.advance)))} />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Unpaid orders" padded={false}>
            {unpaidOrders.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">None.</p>
            ) : (
              <Table head={["Order", "Customer", "Status", "Placed", "Amount"]}>
                {unpaidOrders.map((o) => (
                  <tr key={o.id}>
                    <td className={td}>
                      <Link href={`/admin/orders/${o.id}`} className="font-bold text-terracotta hover:underline">#{o.number}</Link>
                    </td>
                    <td className={td}>{o.customerName}</td>
                    <td className={td}><Badge tone={o.status === "COMPLETED" || o.status === "SERVED" ? "red" : "neutral"}>{o.status.toLowerCase()}</Badge></td>
                    <td className={`${td} text-[13px] text-ink-soft`}>{fmtDay(dateOnly(istDateOf(o.createdAt)), { day: "numeric", month: "short" })}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>{rupees(o.total)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
          <Panel title="Mess dues" padded={false}>
            {messDues.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">None.</p>
            ) : (
              <Table head={["Subscription", "Customer", "Fee", "Paid", "Pending"]}>
                {messDues.map(({ x, d }) => (
                  <tr key={x.id}>
                    <td className={td}><Link href={`/admin/mess/subscriptions/${x.id}`} className="font-mono text-[13px] font-bold text-terracotta">{x.code}</Link></td>
                    <td className={td}>{x.member.name}</td>
                    <td className={`${td} tabular-nums`}>{rupees(x.totalFee)}</td>
                    <td className={`${td} tabular-nums`}>{rupees(d.net)}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>{rupees(d.pending)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
          <Panel title="PG rent & advances" padded={false}>
            {pgDues.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">None.</p>
            ) : (
              <Table head={["Resident", "Rent (this month)", "Advance due"]}>
                {pgDues.map(({ r, rent, advance }) => (
                  <tr key={r.id}>
                    <td className={td}><Link href="/admin/pg?tab=residents" className="font-semibold hover:underline">{r.name}</Link></td>
                    <td className={`${td} tabular-nums`}>{rent ? rupees(rent) : "—"}</td>
                    <td className={`${td} tabular-nums`}>{advance ? rupees(advance) : "—"}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
          <Panel title="Salaries recorded as pending / partial" padded={false}>
            {salaryPending.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">None. See Payroll for each month&rsquo;s full statement.</p>
            ) : (
              <Table head={["Staff", "Period", "Status", "Amount"]}>
                {salaryPending.map((p) => (
                  <tr key={p.id}>
                    <td className={td}><Link href={`/admin/payroll/${p.worker.id}?m=${p.periodStart.toISOString().slice(0, 7)}`} className="font-semibold hover:underline">{p.worker.name}</Link></td>
                    <td className={`${td} text-[13px]`}>{fmtDay(p.periodStart, { day: "numeric", month: "short" })} – {fmtDay(p.periodEnd, { day: "numeric", month: "short" })}</td>
                    <td className={td}><Badge tone="amber">{p.status.toLowerCase()}</Badge></td>
                    <td className={`${td} text-right tabular-nums`}>{rupees(p.amount)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>
      </>
    );
  }

  const [orders, refunds, mess, pg, salaries, expenses] = await Promise.all([
    db.order.findMany({ where: { paymentStatus: { in: ["PAID", "REFUNDED"] }, paidAt: { gte: s, lt: e } }, select: { id: true, number: true, customerName: true, total: true, paymentMethod: true, paymentRef: true, paidAt: true } }),
    db.order.findMany({ where: { refundedAt: { gte: s, lt: e }, refundAmount: { gt: 0 } }, select: { id: true, number: true, customerName: true, refundAmount: true, refundReason: true, paymentMethod: true, refundedAt: true } }),
    db.messPayment.findMany({ where: { paidOn: dr }, include: { member: { select: { name: true } }, subscription: { select: { id: true, code: true } } } }),
    db.pgPayment.findMany({ where: { paidOn: dr }, include: { resident: { select: { name: true } } } }),
    db.salaryPayment.findMany({ where: { paidOn: dr, status: { not: "PENDING" } }, include: { worker: { select: { id: true, name: true } } } }),
    db.expense.findMany({ where: { deletedAt: null, date: dr, NOT: { category: { name: "Staff salaries" } } }, include: { category: { select: { name: true } } } }),
  ]);

  const rows: Row[] = [
    ...orders.map((o) => ({ key: `o${o.id}`, date: istDateOf(o.paidAt!), module: "Restaurant", party: o.customerName, detail: `Order #${o.number}`, method: o.paymentMethod ?? "OTHER", reference: o.paymentRef, amount: toNum(o.total), href: `/admin/orders/${o.id}` })),
    ...refunds.map((o) => ({ key: `r${o.id}`, date: istDateOf(o.refundedAt!), module: "Restaurant", party: o.customerName, detail: `Refund · order #${o.number}${o.refundReason ? ` · ${o.refundReason}` : ""}`, method: o.paymentMethod ?? "OTHER", reference: null, amount: -toNum(o.refundAmount), href: `/admin/orders/${o.id}` })),
    ...mess.map((p) => ({ key: `m${p.id}`, date: p.paidOn.toISOString().slice(0, 10), module: "Mess", party: p.member.name, detail: `${p.type === "REFUND" ? "Refund" : "Fee"}${p.subscription ? ` · ${p.subscription.code}` : ""}`, method: p.method, reference: p.reference, amount: (p.type === "REFUND" ? -1 : 1) * toNum(p.amount), href: p.subscription ? `/admin/mess/subscriptions/${p.subscription.id}` : "/admin/mess?tab=payments" })),
    ...pg.map((p) => ({ key: `p${p.id}`, date: p.paidOn.toISOString().slice(0, 10), module: p.type === "DEPOSIT" || p.type === "DEPOSIT_REFUND" ? "PG advance" : "PG", party: p.resident.name, detail: { RENT: `Rent${p.forMonth ? ` · ${p.forMonth.toISOString().slice(0, 7)}` : ""}`, DEPOSIT: "Advance / deposit", DEPOSIT_REFUND: "Advance refunded", OTHER: "Other charge" }[p.type], method: p.method, reference: p.reference, amount: (p.type === "DEPOSIT_REFUND" ? -1 : 1) * toNum(p.amount), href: "/admin/pg?tab=payments" })),
    ...salaries.map((p) => ({ key: `s${p.id}`, date: p.paidOn!.toISOString().slice(0, 10), module: "Salary", party: p.worker.name, detail: `Salary ${p.periodStart.toISOString().slice(0, 7)}`, method: p.method, reference: null, amount: -toNum(p.amount), href: `/admin/staff/${p.worker.id}` })),
    ...expenses.map((x) => ({ key: `e${x.id}`, date: x.date.toISOString().slice(0, 10), module: x.category.name === "Inventory purchases" ? "Purchases" : "Expense", party: x.title, detail: x.category.name, method: x.paymentMethod, reference: x.reference, amount: -toNum(x.amount), href: "/admin/expenses" })),
  ];
  const q = sp.q?.trim().toLowerCase();
  const shown = rows.filter((r) => !q || `${r.party} ${r.detail} ${r.reference ?? ""}`.toLowerCase().includes(q)).sort((a, b) => b.date.localeCompare(a.date) || a.module.localeCompare(b.module));
  const inflow = rows.filter((r) => r.amount > 0 && r.module !== "PG advance").reduce((t, r) => t + r.amount, 0);
  const outflow = rows.filter((r) => r.amount < 0 && r.module !== "PG advance").reduce((t, r) => t - r.amount, 0);
  const advances = rows.filter((r) => r.module === "PG advance").reduce((t, r) => t + r.amount, 0);
  const byMethod = new Map<string, number>();
  for (const r of rows) if (r.amount > 0) byMethod.set(r.method, (byMethod.get(r.method) ?? 0) + r.amount);
  const byModule = new Map<string, number>();
  for (const r of rows) byModule.set(r.module, (byModule.get(r.module) ?? 0) + r.amount);

  return (
    <>
      <PageHeader title="Payments" description="Every recorded payment across orders, mess, PG, purchases, expenses and salaries — with method and transaction reference." />
      {tabs}
      <div className="mb-4">
        <DateFilter from={from} to={to} extra={{}} search={sp.q} searchPlaceholder="Name, order, reference…" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Money in" value={rupees(inflow)} tone="good" sub={[...byMethod].map(([k, v]) => `${PAYMENT_METHOD[k] ?? k} ${rupees(v)}`).join(" · ") || undefined} />
        <Stat label="Money out" value={rupees(outflow)} sub="Refunds, expenses, purchases, salaries" />
        <Stat label="Net" value={rupees(inflow - outflow)} tone={inflow - outflow < 0 ? "bad" : undefined} />
        <Stat label="PG advances held (net)" value={rupees(advances)} sub="Not income — owed back at move-out" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2 text-[12.5px]">
        {[...byModule].map(([k, v]) => (
          <span key={k} className="rounded-full bg-paper px-3 py-1 ring-1 ring-line">
            {k}: <b className={cx("tabular-nums", v < 0 && "text-danger")}>{rupees(v)}</b>
          </span>
        ))}
      </div>
      <Panel padded={false}>
        {shown.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No payments in this period" />
          </div>
        ) : (
          <Table head={["Date", "Area", "Party", "Detail", "Method", "Reference", "Amount"]}>
            {shown.map((r) => (
              <tr key={r.key} className="hover:bg-cream/40">
                <td className={`${td} whitespace-nowrap text-[13px]`}>{fmtDay(dateOnly(r.date), { day: "numeric", month: "short" })}</td>
                <td className={td}>
                  <Badge tone={r.module === "Restaurant" ? "green" : r.module === "Mess" ? "blue" : r.module.startsWith("PG") ? "amber" : "neutral"}>{r.module}</Badge>
                </td>
                <td className={`${td} font-medium`}>{r.party}</td>
                <td className={`${td} text-[13px] text-ink-soft`}>
                  <Link href={r.href} className="hover:underline">
                    {r.detail}
                  </Link>
                </td>
                <td className={`${td} text-[13px]`}>{PAYMENT_METHOD[r.method] ?? r.method}</td>
                <td className={`${td} text-[12.5px] text-ink-soft`}>{r.reference ?? "—"}</td>
                <td className={cx(td, "text-right font-semibold tabular-nums", r.amount < 0 && "text-danger")}>{r.amount < 0 ? `−${rupees(-r.amount)}` : rupees(r.amount)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <div className="mt-4">
        <Note>
          Restaurant payments are dated when the order was marked paid. Online card/UPI gateway payments are not connected — no payment is ever marked successful from the browser; staff record each payment after receiving it. Exports: {" "}
          <a className="font-semibold text-terracotta" href={`/admin/export/orders?from=${from}&to=${to}`}>orders</a>,{" "}
          <a className="font-semibold text-terracotta" href={`/admin/export/mess-payments?from=${from}&to=${to}`}>mess</a>,{" "}
          <a className="font-semibold text-terracotta" href={`/admin/export/pg-payments?from=${from}&to=${to}`}>PG</a>,{" "}
          <a className="font-semibold text-terracotta" href={`/admin/export/expenses?from=${from}&to=${to}`}>expenses</a>,{" "}
          <a className="font-semibold text-terracotta" href={`/admin/export/salaries?from=${addDays(from, -31)}&to=${to}`}>salaries</a>.
        </Note>
      </div>
    </>
  );
}
