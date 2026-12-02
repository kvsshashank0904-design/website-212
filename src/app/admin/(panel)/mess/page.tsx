import { Download, MessageCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, isoDate, monthStart, rupees, toNum, todayISO, waHref } from "@/lib/format";
import { DAY_NAMES } from "@/lib/settings";
import { MEAL, PAYMENT_METHOD } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { MealCountForm, MemberButton, MenuGrid, PaymentButton, PlanButton } from "./mess-client";
import { deleteMessPaymentAction } from "./actions";

export const metadata = { title: "Mess" };

export default async function MessPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const user = await requirePermission("mess.counts");
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const tab = isAdmin ? sp.tab ?? "members" : "counts";
  const today = todayISO();
  const mStart = monthStart(today);

  const [plans, activeCount, due, upcoming, monthPaid] = await Promise.all([
    db.messPlan.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { members: { where: { status: "ACTIVE" } } } } } }),
    db.messMember.count({ where: { status: "ACTIVE" } }),
    db.messMember.count({ where: { status: "ACTIVE", renewalDate: { lte: dateOnly(today) } } }),
    db.messMember.count({ where: { status: "ACTIVE", renewalDate: { gt: dateOnly(today), lte: dateOnly(addDays(today, 7)) } } }),
    db.messPayment.aggregate({ where: { paidOn: { gte: dateOnly(mStart), lte: dateOnly(today) } }, _sum: { amount: true } }),
  ]);
  const planOpts = plans.map((p) => ({ id: p.id, name: p.name, price: p.price === null ? null : toNum(p.price), durationDays: p.durationDays }));

  const tabs = isAdmin
    ? [
        { key: "members", label: "Members", href: "/admin/mess" },
        { key: "dues", label: "Dues & renewals", href: "/admin/mess?tab=dues", count: due + upcoming },
        { key: "payments", label: "Payments", href: "/admin/mess?tab=payments" },
        { key: "plans", label: "Plans", href: "/admin/mess?tab=plans" },
        { key: "menu", label: "Weekly menu", href: "/admin/mess?tab=menu" },
        { key: "counts", label: "Meal counts", href: "/admin/mess?tab=counts" },
      ]
    : [{ key: "counts", label: "Meal counts", href: "/admin/mess?tab=counts" }];

  let body: React.ReactNode = null;

  if (tab === "members" || tab === "dues") {
    const status = sp.status ?? "ACTIVE";
    const members = await db.messMember.findMany({
      where: tab === "dues" ? { status: "ACTIVE", renewalDate: { lte: dateOnly(addDays(today, 7)) } } : status === "ALL" ? {} : { status: status as never },
      orderBy: tab === "dues" ? { renewalDate: "asc" } : { name: "asc" },
      include: { plan: { select: { name: true } }, payments: { orderBy: { paidOn: "desc" }, take: 1 } },
    });
    body = (
      <>
        {tab === "members" ? (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {["ACTIVE", "PAUSED", "LEFT", "ALL"].map((s) => (
              <a key={s} href={`/admin/mess?status=${s}`} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${status === s ? "bg-ink text-ivory" : "bg-paper ring-1 ring-line"}`}>
                {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
              </a>
            ))}
          </div>
        ) : null}
        <Panel padded={false}>
          {members.length === 0 ? (
            <div className="p-5">
              <EmptyState title={tab === "dues" ? "No fees due in the next 7 days" : "No members"}>{tab === "dues" ? "Everyone is paid up." : "Add mess members to track fees and renewals."}</EmptyState>
            </div>
          ) : (
            <Table head={["Member", "Plan", "Fee", "Joined", "Renewal", "Last payment", "Status", ""]}>
              {members.map((m) => {
                const r = isoDate(m.renewalDate);
                const overdue = m.status === "ACTIVE" && r && r <= today;
                return (
                  <tr key={m.id}>
                    <td className={td}>
                      <p className="font-semibold">{m.name}</p>
                      <p className="text-[12px] text-muted">{m.phone}</p>
                    </td>
                    <td className={`${td} text-ink-soft`}>{m.plan?.name ?? "—"}</td>
                    <td className={`${td} tabular-nums`}>{rupees(m.monthlyFee)}</td>
                    <td className={`${td} text-ink-soft`}>{fmtDay(m.joinedOn, { day: "numeric", month: "short", year: "2-digit" })}</td>
                    <td className={td}>{r ? <Badge tone={overdue ? "red" : r <= addDays(today, 7) ? "amber" : "neutral"}>{overdue ? `Due since ${fmtDay(m.renewalDate, { day: "numeric", month: "short" })}` : fmtDay(m.renewalDate, { day: "numeric", month: "short" })}</Badge> : "—"}</td>
                    <td className={`${td} text-[13px] text-ink-soft`}>{m.payments[0] ? `${rupees(m.payments[0].amount)} · ${fmtDay(m.payments[0].paidOn, { day: "numeric", month: "short" })}` : "None"}</td>
                    <td className={td}>
                      <Badge tone={m.status === "ACTIVE" ? "green" : m.status === "PAUSED" ? "amber" : "neutral"}>{m.status.toLowerCase()}</Badge>
                    </td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {overdue ? (
                        <a href={waHref(m.phone, `Hi ${m.name}, a gentle reminder from BK's Mess: your mess fee of ₹${toNum(m.monthlyFee)} is due. Thank you!`)} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost", "sm")} title="WhatsApp reminder">
                          <MessageCircle className="size-4 text-leaf" />
                        </a>
                      ) : null}
                      <PaymentButton member={{ id: m.id, name: m.name, fee: toNum(m.monthlyFee), renewal: r || today, duration: plans.find((p) => p.id === m.planId)?.durationDays ?? 30 }} />
                      <MemberButton plans={planOpts} member={{ id: m.id, name: m.name, phone: m.phone, email: m.email, planId: m.planId, monthlyFee: toNum(m.monthlyFee), joinedOn: isoDate(m.joinedOn), renewalDate: r, status: m.status, notes: m.notes }} />
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Panel>
      </>
    );
  } else if (tab === "payments") {
    const payments = await db.messPayment.findMany({ orderBy: { paidOn: "desc" }, take: 200, include: { member: { select: { name: true } } } });
    body = (
      <Panel padded={false} title="Recent payments" action={<a href={`/admin/export/mess-payments?from=${addDays(today, -365)}&to=${today}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-terracotta"><Download className="size-3.5" /> CSV</a>}>
        {payments.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13.5px] text-muted">No payments yet. Record one from a member&rsquo;s row.</p>
        ) : (
          <Table head={["Paid on", "Member", "Covers", "Method", "Amount", ""]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className={`${td} whitespace-nowrap`}>{fmtDay(p.paidOn)}</td>
                <td className={`${td} font-medium`}>{p.member.name}</td>
                <td className={`${td} text-[13px] text-ink-soft`}>{fmtDay(p.periodStart, { day: "numeric", month: "short" })} – {fmtDay(p.periodEnd, { day: "numeric", month: "short" })}</td>
                <td className={`${td} text-ink-soft`}>{PAYMENT_METHOD[p.method]}</td>
                <td className={`${td} font-semibold tabular-nums`}>{rupees(p.amount)}</td>
                <td className={td}>
                  <ActionButton action={deleteMessPaymentAction} fields={{ id: p.id }} confirm="Delete this payment record?" variant="ghost">
                    Delete
                  </ActionButton>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    );
  } else if (tab === "plans") {
    body = (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className="rounded-2xl border border-line bg-paper p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold">{p.name}</p>
                <p className="text-[12.5px] text-muted">{p.meals.map((m) => MEAL[m]).join(" · ")} · {p.durationDays} days</p>
              </div>
              <PlanButton plan={{ id: p.id, name: p.name, description: p.description, meals: p.meals, price: p.price === null ? null : toNum(p.price), durationDays: p.durationDays, isPublic: p.isPublic, isActive: p.isActive, sortOrder: p.sortOrder }} />
            </div>
            {p.description ? <p className="mt-2 text-[13.5px] text-ink-soft">{p.description}</p> : null}
            <p className="mt-3 text-2xl font-extrabold tabular-nums">{p.price === null ? <span className="text-[14px] font-semibold text-[#8a5a12]">Price not set — shows “Ask for price”</span> : rupees(p.price)}</p>
            <p className="mt-2 flex gap-1.5">
              <Badge>{p._count.members} active</Badge>
              {!p.isPublic ? <Badge tone="amber">Hidden on website</Badge> : null}
              {!p.isActive ? <Badge tone="red">Inactive</Badge> : null}
            </p>
          </div>
        ))}
        <div className="grid place-items-center rounded-2xl border border-dashed border-sand p-5">
          <PlanButton />
        </div>
      </div>
    );
  } else if (tab === "menu") {
    const entries = await db.messMenuEntry.findMany();
    body = (
      <Panel title="Weekly mess menu" action={<span className="text-[12.5px] text-muted">Leave a cell empty if not served</span>}>
        <MenuGrid days={DAY_NAMES} values={Object.fromEntries(entries.map((e) => [`${e.dayOfWeek}_${e.meal}`, e.items]))} />
      </Panel>
    );
  } else {
    const counts = await db.messMealCount.findMany({ where: { date: { gte: dateOnly(addDays(today, -13)) } }, orderBy: [{ date: "desc" }, { meal: "asc" }] });
    const dates = [...new Set(counts.map((c) => isoDate(c.date)))];
    body = (
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Panel title="Record a meal count">
          <MealCountForm />
        </Panel>
        <Panel title="Last 14 days" padded={false}>
          {dates.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted">No counts recorded yet.</p>
          ) : (
            <Table head={["Date", "Breakfast", "Lunch", "Dinner", "Total"]}>
              {dates.map((d) => {
                const c = (m: string) => counts.find((x) => isoDate(x.date) === d && x.meal === m)?.count;
                return (
                  <tr key={d}>
                    <td className={`${td} whitespace-nowrap`}>{fmtDay(dateOnly(d), { weekday: "short", day: "numeric", month: "short" })}</td>
                    <td className={`${td} tabular-nums`}>{c("BREAKFAST") ?? "—"}</td>
                    <td className={`${td} tabular-nums`}>{c("LUNCH") ?? "—"}</td>
                    <td className={`${td} tabular-nums`}>{c("DINNER") ?? "—"}</td>
                    <td className={`${td} font-semibold tabular-nums`}>{(c("BREAKFAST") ?? 0) + (c("LUNCH") ?? 0) + (c("DINNER") ?? 0)}</td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Panel>
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Mess" description="Students' mess members, coupon plans, fees and renewals." actions={isAdmin ? <MemberButton plans={planOpts} /> : null} />
      {isAdmin ? (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Active members" value={activeCount} />
          <Stat label="Fees due now" value={due} tone={due ? "bad" : "good"} href="/admin/mess?tab=dues" />
          <Stat label="Renewals in 7 days" value={upcoming} tone={upcoming ? "warn" : undefined} href="/admin/mess?tab=dues" />
          <Stat label="Collected this month" value={rupees(monthPaid._sum.amount ?? 0)} />
        </div>
      ) : null}
      <Tabs active={tab} tabs={tabs} />
      {body}
    </>
  );
}
