import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { describe } from "@/lib/mess";
import { addDays, fmtDateTime, fmtDay, rupees, toNum, todayISO, waHref } from "@/lib/format";
import { MESS_STATE, PAY_STATE, PAYMENT_METHOD } from "@/lib/labels";
import { PageHeader, Panel, Table, td } from "@/components/admin/parts";
import { Badge, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { PrintButton } from "@/components/admin/print-button";
import { CancelSubscription, RenewSubscription, TxnForm } from "../../subscriptions-client";
import { setSubscriptionStatusAction } from "../../actions";

export const metadata = { title: "Mess subscription" };

export default async function SubscriptionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const today = todayISO();
  const [sub, plans, s] = await Promise.all([
    db.messSubscription.findUnique({ where: { id }, include: { member: true, plan: true, payments: { orderBy: { createdAt: "asc" } } } }),
    db.messPlan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
  ]);
  if (!sub) notFound();
  const d = describe(sub, today);
  const history = await db.messSubscription.findMany({ where: { memberId: sub.memberId, NOT: { id: sub.id } }, orderBy: { startDate: "desc" }, take: 10 });
  const renewed = await db.messSubscription.findFirst({ where: { renewedFromId: sub.id } });

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          back={{ href: "/admin/mess", label: "Mess" }}
          title={`${sub.member.name} · ${sub.code}`}
          description={`${sub.planName} · registered ${fmtDateTime(sub.createdAt)} ${sub.source === "ONLINE" ? "online" : "at the counter"}`}
          actions={
            <>
              <Badge tone={MESS_STATE[d.effective].tone} className="h-8 px-3 text-[13px]">
                {MESS_STATE[d.effective].label}
              </Badge>
              {sub.status === "PENDING" ? (
                <ActionButton action={setSubscriptionStatusAction} fields={{ id: sub.id, to: "ACTIVE" }} variant="primary" size="md">
                  Confirm registration
                </ActionButton>
              ) : null}
              {d.pending > 0 ? (
                <a
                  href={waHref(sub.member.phone, `Hi ${sub.member.name}, this is ${s.brandName} mess. Your plan ${sub.code} (${sub.planName}) has ₹${d.pending} pending. Thank you!`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass("secondary")}
                >
                  <MessageCircle className="size-4" /> Reminder
                </a>
              ) : null}
              <PrintButton />
            </>
          }
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Panel>
            <div className="mb-4 hidden print:block">
              <p className="text-lg font-extrabold">{s.legalName || s.brandName}</p>
              <p className="text-[13px]">Mess subscription receipt · {sub.code}</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[14px]">
              <dt className="text-muted">Customer</dt>
              <dd className="font-semibold">
                {sub.member.name} · {sub.member.phone}
              </dd>
              <dt className="text-muted">Plan</dt>
              <dd>{sub.planName}</dd>
              <dt className="text-muted">Period</dt>
              <dd>
                {fmtDay(sub.startDate)} → {fmtDay(sub.endDate)}
                {d.effective === "ACTIVE" ? <span className="text-muted"> · {d.daysLeft} days left</span> : null}
              </dd>
              <dt className="text-muted">Plan fee</dt>
              <dd className="tabular-nums">{rupees(sub.totalFee, true)}</dd>
              <dt className="text-muted">Paid</dt>
              <dd className="tabular-nums">{rupees(d.paid, true)}</dd>
              {d.refunded ? (
                <>
                  <dt className="text-muted">Refunded</dt>
                  <dd className="tabular-nums text-danger">−{rupees(d.refunded, true)}</dd>
                </>
              ) : null}
              <dt className="font-bold">Pending</dt>
              <dd className="font-bold tabular-nums">
                {rupees(d.pending, true)} <Badge tone={PAY_STATE[d.state].tone}>{PAY_STATE[d.state].label}</Badge>
              </dd>
            </dl>
            {sub.notes ? <p className="mt-4 whitespace-pre-line rounded-xl bg-cream/60 p-3 text-[13px]">{sub.notes}</p> : null}
            {sub.renewedFromId ? (
              <p className="mt-3 text-[13px] text-muted print:hidden">
                Renewal of an earlier plan.
              </p>
            ) : null}
            {renewed ? (
              <p className="mt-3 text-[13px] print:hidden">
                Renewed as{" "}
                <Link href={`/admin/mess/subscriptions/${renewed.id}`} className="font-semibold text-terracotta">
                  {renewed.code}
                </Link>
              </p>
            ) : null}
          </Panel>
          <Panel title="Transactions" padded={false}>
            {sub.payments.length === 0 ? (
              <p className="px-5 py-6 text-[13.5px] text-muted">No payments yet.</p>
            ) : (
              <Table head={["Date", "Type", "Method", "Reference", "Amount"]}>
                {sub.payments.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>{fmtDay(p.paidOn)}</td>
                    <td className={td}>
                      <Badge tone={p.type === "REFUND" ? "red" : "green"}>{p.type === "REFUND" ? "Refund" : "Payment"}</Badge>
                    </td>
                    <td className={td}>{PAYMENT_METHOD[p.method]}</td>
                    <td className={`${td} text-[12.5px]`}>{p.reference ?? "—"}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>
                      {p.type === "REFUND" ? "−" : ""}
                      {rupees(p.amount, true)}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
          {history.length ? (
            <Panel title="Other plans of this customer" padded={false} className="print:hidden">
              <ul className="divide-y divide-line text-[13.5px]">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between px-5 py-2.5">
                    <Link href={`/admin/mess/subscriptions/${h.id}`} className="font-mono font-semibold text-terracotta">
                      {h.code}
                    </Link>
                    <span className="text-muted">
                      {h.planName} · {fmtDay(h.startDate, { day: "numeric", month: "short" })} – {fmtDay(h.endDate, { day: "numeric", month: "short", year: "2-digit" })} · {rupees(h.totalFee)}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
        <div className="space-y-6 print:hidden">
          {sub.status !== "CANCELLED" || d.net > 0 ? (
            <Panel title="Record payment or refund">
              <TxnForm subscriptionId={sub.id} pending={d.pending} net={d.net} today={today} />
              <p className="mt-3 text-[12px] text-muted">Payments are only recorded here by staff after money is received — online registrations never mark themselves paid.</p>
            </Panel>
          ) : null}
          {sub.status !== "CANCELLED" && !renewed ? (
            <Panel title="Renew">
              <RenewSubscription id={sub.id} plans={plans.map((p) => ({ id: p.id, name: p.name, price: p.price === null ? null : toNum(p.price), durationDays: p.durationDays }))} currentPlanId={sub.planId} suggestedStart={addDays(d.end, 1) < today ? today : addDays(d.end, 1)} />
            </Panel>
          ) : null}
          {sub.status !== "CANCELLED" ? (
            <Panel title="Cancel">
              <CancelSubscription id={sub.id} />
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
