import { Download, MessageCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, isoDate, istDateOf, monthStart, rupees, toNum, todayISO, waHref } from "@/lib/format";
import { DAY_NAMES, getSettings } from "@/lib/settings";
import { MEAL, PAYMENT_METHOD } from "@/lib/labels";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { MealCountForm, MemberButton, MenuGrid, PaymentButton, PlanButton } from "./mess-client";
import { NewSubscriptionButton } from "./subscriptions-client";
import { describe } from "@/lib/mess";
import { MESS_STATE, PAY_STATE } from "@/lib/labels";
import Link from "next/link";
import { deleteMessPaymentAction } from "./actions";

export const metadata = { title: "Mess" };

export default async function MessPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; q?: string; state?: string }> }) {
  const user = await requirePermission("mess.counts");
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const tab = isAdmin ? sp.tab ?? "subs" : "counts";
  const today = todayISO();
  const mStart = monthStart(today);

  const [plans, activeCount, due, upcoming, monthPaid, monthRefund, subs, settings] = await Promise.all([
    db.messPlan.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { members: { where: { status: "ACTIVE" } } } } } }),
    db.messMember.count({ where: { status: "ACTIVE" } }),
    db.messMember.count({ where: { status: "ACTIVE", renewalDate: { lte: dateOnly(today) } } }),
    db.messMember.count({ where: { status: "ACTIVE", renewalDate: { gt: dateOnly(today), lte: dateOnly(addDays(today, 7)) } } }),
    db.messPayment.aggregate({ where: { type: "PAYMENT", paidOn: { gte: dateOnly(mStart), lte: dateOnly(today) } }, _sum: { amount: true } }),
    db.messPayment.aggregate({ where: { type: "REFUND", paidOn: { gte: dateOnly(mStart), lte: dateOnly(today) } }, _sum: { amount: true } }),
    isAdmin ? db.messSubscription.findMany({ orderBy: { createdAt: "desc" }, include: { member: { select: { id: true, name: true, phone: true } }, payments: { select: { type: true, amount: true, paidOn: true } } } }) : Promise.resolve([]),
    getSettings(),
  ]);
  const described = subs.map((x) => ({ ...x, d: describe(x, today) }));
  const expDays = settings.messExpiryAlertDays;
  const planOpts = plans.map((p) => ({ id: p.id, name: p.name, price: p.price === null ? null : toNum(p.price), durationDays: p.durationDays }));

  const tabs = isAdmin
    ? [
        { key: "subs", label: "Subscriptions", href: "/admin/mess", count: described.filter((x) => x.d.effective === "PENDING").length || undefined },
        { key: "members", label: "Members", href: "/admin/mess?tab=members" },
        { key: "dues", label: "Dues & renewals", href: "/admin/mess?tab=dues", count: due + upcoming },
        { key: "payments", label: "Payments", href: "/admin/mess?tab=payments" },
        { key: "plans", label: "Plans", href: "/admin/mess?tab=plans" },
        { key: "menu", label: "Weekly menu", href: "/admin/mess?tab=menu" },
        { key: "counts", label: "Meal counts", href: "/admin/mess?tab=counts" },
      ]
    : [{ key: "counts", label: "Meal counts", href: "/admin/mess?tab=counts" }];

  let body: React.ReactNode = null;

  if (tab === "subs") {
    const q = sp.q?.trim().toLowerCase();
    const state = sp.state ?? "";
    const list = described
      .filter((x) => !state || (state === "EXPIRING" ? x.d.effective === "ACTIVE" && x.d.daysLeft <= expDays : state === "DUES" ? x.d.pending > 0 && x.d.effective !== "CANCELLED" : x.d.effective === state))
      .filter((x) => !q || x.member.name.toLowerCase().includes(q) || x.member.phone.includes(q) || x.code.toLowerCase().includes(q));
    const byPlan = new Map<string, number>();
    for (const x of described) for (const p of x.payments) if (isoDate(p.paidOn) >= mStart) byPlan.set(x.planName, (byPlan.get(x.planName) ?? 0) + (p.type === "REFUND" ? -1 : 1) * toNum(p.amount));
    const lookup = q && /^\d{6,}$/.test(q.replace(/\D/g, "")) ? described.filter((x) => x.member.phone.replace(/\D/g, "").endsWith(q.replace(/\D/g, "").slice(-10))) : null;
    const chip = (k: string, l: string) => (
      <a key={k} href={`/admin/mess?state=${k}`} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${state === k ? "bg-ink text-ivory" : "bg-paper ring-1 ring-line"}`}>
        {l}
      </a>
    );
    body = (
      <>
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Active now" value={described.filter((x) => x.d.effective === "ACTIVE").length} href="/admin/mess?state=ACTIVE" />
          <Stat label={`Expiring in ${expDays} days`} value={described.filter((x) => x.d.effective === "ACTIVE" && x.d.daysLeft <= expDays).length} tone="warn" href="/admin/mess?state=EXPIRING" />
          <Stat label="Expired" value={described.filter((x) => x.d.effective === "EXPIRED").length} href="/admin/mess?state=EXPIRED" />
          <Stat label="Awaiting confirmation" value={described.filter((x) => x.d.effective === "PENDING").length} tone={described.some((x) => x.d.effective === "PENDING") ? "bad" : undefined} href="/admin/mess?state=PENDING" />
          <Stat label="Registered today" value={described.filter((x) => istDateOf(x.createdAt) === today).length} />
          <Stat label="Outstanding" value={rupees(described.filter((x) => x.d.effective !== "CANCELLED").reduce((t, x) => t + x.d.pending, 0))} href="/admin/mess?state=DUES" />
          <Stat label="Customers" value={new Set(described.map((x) => x.member.id)).size} />
          <Stat label="Collected this month (net)" value={rupees(toNum(monthPaid._sum.amount) - toNum(monthRefund._sum.amount))} sub={[...byPlan].map(([k, v]) => `${k} ${rupees(v)}`).join(" · ") || undefined} />
        </div>
        <form className="mb-3 flex flex-wrap items-center gap-2">
          <input name="q" defaultValue={sp.q} placeholder="Name, mobile or MS- code — check if active" className="h-9 w-80 rounded-xl border border-line bg-paper px-3 text-[13px]" />
          <button className="h-9 rounded-xl bg-ink px-4 text-[13px] font-semibold text-ivory">Search</button>
          <span className="ml-2 flex flex-wrap gap-1.5">
            {chip("", "All")}
            {chip("ACTIVE", "Active")}
            {chip("PENDING", "Pending")}
            {chip("UPCOMING", "Upcoming")}
            {chip("EXPIRING", "Expiring")}
            {chip("EXPIRED", "Expired")}
            {chip("DUES", "With dues")}
            {chip("CANCELLED", "Cancelled")}
          </span>
        </form>
        {lookup ? (
          <div className={`mb-4 rounded-2xl p-4 text-[14px] ${lookup.some((x) => x.d.effective === "ACTIVE") ? "bg-leaf-soft text-leaf" : "bg-danger-soft text-danger"}`}>
            {lookup.length === 0
              ? "No subscription found for that number."
              : lookup.some((x) => x.d.effective === "ACTIVE")
                ? `✓ Active — ${lookup.find((x) => x.d.effective === "ACTIVE")!.member.name}, valid till ${fmtDay(dateOnly(lookup.find((x) => x.d.effective === "ACTIVE")!.d.end), { day: "numeric", month: "short" })}`
                : `✗ Not active (${MESS_STATE[lookup[0].d.effective].label.toLowerCase()}) — ${lookup[0].member.name}`}
          </div>
        ) : null}
        <Panel padded={false}>
          {list.length === 0 ? (
            <div className="p-5">
              <EmptyState title="No subscriptions here">Customers who register online appear here for confirmation; you can also register someone at the counter.</EmptyState>
            </div>
          ) : (
            <Table head={["Code", "Customer", "Plan", "Period", "Status", "Fee", "Paid", "Pending"]}>
              {list.slice(0, 300).map((x) => (
                <tr key={x.id} className="hover:bg-cream/40">
                  <td className={td}>
                    <Link href={`/admin/mess/subscriptions/${x.id}`} className="font-mono text-[13px] font-bold text-terracotta hover:underline">
                      {x.code}
                    </Link>
                    {x.source === "ONLINE" ? <p className="text-[11px] text-muted">online</p> : null}
                  </td>
                  <td className={td}>
                    <p className="font-semibold">{x.member.name}</p>
                    <p className="text-[12px] text-muted">{x.member.phone}</p>
                  </td>
                  <td className={`${td} text-ink-soft`}>{x.planName}</td>
                  <td className={`${td} whitespace-nowrap text-[13px] text-ink-soft`}>
                    {fmtDay(x.startDate, { day: "numeric", month: "short" })} – {fmtDay(x.endDate, { day: "numeric", month: "short" })}
                    {x.d.effective === "ACTIVE" ? <p className="text-[11.5px]">{x.d.daysLeft} days left</p> : null}
                  </td>
                  <td className={td}>
                    <Badge tone={MESS_STATE[x.d.effective].tone}>{MESS_STATE[x.d.effective].label}</Badge>
                  </td>
                  <td className={`${td} tabular-nums`}>{rupees(x.totalFee)}</td>
                  <td className={`${td} tabular-nums`}>{rupees(x.d.net)}</td>
                  <td className={td}>{x.d.pending > 0 ? <Badge tone="amber">{rupees(x.d.pending)}</Badge> : <Badge tone={PAY_STATE[x.d.state].tone}>{PAY_STATE[x.d.state].label}</Badge>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </>
    );
  } else if (tab === "members" || tab === "dues") {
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
          <Table head={["Date", "Member", "Covers", "Method", "Ref", "Amount", ""]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className={`${td} whitespace-nowrap`}>{fmtDay(p.paidOn)}</td>
                <td className={`${td} font-medium`}>{p.member.name}</td>
                <td className={`${td} text-[13px] text-ink-soft`}>{fmtDay(p.periodStart, { day: "numeric", month: "short" })} – {fmtDay(p.periodEnd, { day: "numeric", month: "short" })}</td>
                <td className={`${td} text-ink-soft`}>{PAYMENT_METHOD[p.method]}</td>
                <td className={`${td} text-[12.5px] text-ink-soft`}>{p.reference ?? "—"}</td>
                <td className={`${td} font-semibold tabular-nums ${p.type === "REFUND" ? "text-danger" : ""}`}>{p.type === "REFUND" ? `−${rupees(p.amount)} refund` : rupees(p.amount)}</td>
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
              <PlanButton plan={{ id: p.id, name: p.name, mealTimings: p.mealTimings, terms: p.terms, description: p.description, meals: p.meals, price: p.price === null ? null : toNum(p.price), durationDays: p.durationDays, isPublic: p.isPublic, isActive: p.isActive, sortOrder: p.sortOrder }} />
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
      <PageHeader
        title="Mess"
        description="Mess subscriptions (separate from PG), plans, payments, renewals and meal counts. Pending = plan fee − (payments − refunds)."
        actions={isAdmin ? <NewSubscriptionButton plans={planOpts.filter((p) => plans.find((x) => x.id === p.id)?.isActive)} members={[...new Map(subs.map((x) => [x.member.id, { id: x.member.id, label: `${x.member.name} · ${x.member.phone}` }])).values()]} today={today} /> : null}
      />
      {isAdmin && tab !== "subs" ? (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Active members" value={activeCount} />
          <Stat label="Fees due now" value={due} tone={due ? "bad" : "good"} href="/admin/mess?tab=dues" />
          <Stat label="Renewals in 7 days" value={upcoming} tone={upcoming ? "warn" : undefined} href="/admin/mess?tab=dues" />
          <Stat label="Collected this month (net)" value={rupees(toNum(monthPaid._sum.amount) - toNum(monthRefund._sum.amount))} />
        </div>
      ) : null}
      <Tabs active={tab} tabs={tabs} />
      {body}
    </>
  );
}
