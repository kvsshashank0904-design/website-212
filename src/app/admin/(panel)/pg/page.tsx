import { Download, MessageCircle, BedDouble } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addDays, dateOnly, fmtDay, isoDate, rupees, toNum, todayISO, waHref } from "@/lib/format";
import { APPLICATION_STATUS, PAYMENT_METHOD, ROOM_FOR } from "@/lib/labels";
import Link from "next/link";
import { PageHeader, Panel, Stat, Table, Tabs, td } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass, cx } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { MaintenanceButton, MoveOutButton, PgPaymentButton, ResidentButton, RoomButton } from "./pg-client";
import { deletePgPaymentAction } from "./actions";

export const metadata = { title: "PG" };

function monthsBetween(fromIso: string, toIso: string) {
  const out: string[] = [];
  let y = Number(fromIso.slice(0, 4));
  let m = Number(fromIso.slice(5, 7));
  const ty = Number(toIso.slice(0, 4));
  const tm = Number(toIso.slice(5, 7));
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export default async function PgPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  await requireAdmin();
  const { tab = "rooms", status: appStatus = "PENDING" } = await searchParams;
  const today = todayISO();
  const thisMonth = today.slice(0, 7);

  const residentInclude = { bed: { include: { room: true } }, payments: true } as const;
  const [appCounts, applications, monthCollections, rooms, current, former, payments, maint] = await Promise.all([
    db.pgApplication.groupBy({ by: ["status"], _count: true }),
    tab === "applications" ? db.pgApplication.findMany({ where: appStatus === "ALL" ? {} : { status: appStatus as never }, orderBy: { createdAt: "desc" }, take: 200 }) : Promise.resolve([]),
    db.pgPayment.groupBy({ by: ["type"], where: { paidOn: { gte: dateOnly(`${thisMonth}-01`), lte: dateOnly(today) } }, _sum: { amount: true } }),
    db.pgRoom.findMany({ orderBy: { number: "asc" }, include: { beds: { orderBy: { label: "asc" }, include: { residents: { where: { status: { in: ["ACTIVE", "RESERVED"] } }, select: { id: true, name: true, status: true } } } } } }),
    db.pgResident.findMany({ where: { status: { in: ["ACTIVE", "RESERVED"] } }, orderBy: { name: "asc" }, include: residentInclude }),
    tab === "former" ? db.pgResident.findMany({ where: { status: "LEFT" }, orderBy: { leftOn: "desc" }, include: residentInclude }) : Promise.resolve([]),
    tab === "payments" ? db.pgPayment.findMany({ orderBy: { paidOn: "desc" }, take: 200, include: { resident: { select: { name: true } } } }) : Promise.resolve([]),
    tab === "maintenance" ? db.pgMaintenance.findMany({ orderBy: [{ status: "asc" }, { reportedOn: "desc" }], include: { room: { select: { number: true } } } }) : Promise.resolve([]),
  ]);

  const activeRooms = rooms.filter((r) => r.status === "ACTIVE");
  const beds = activeRooms.reduce((n, r) => n + r.beds.length, 0);
  const occupied = activeRooms.reduce((n, r) => n + r.beds.filter((b) => b.residents.length).length, 0);
  const vacantRooms = activeRooms.filter((r) => r.beds.some((b) => b.residents.length === 0)).length;

  // Outstanding rent per resident (from joining month — max 24 months back — to this month)
  const residents = tab === "former" ? former : current;
  const dues = current
    .filter((r) => r.status === "ACTIVE")
    .map((r) => {
      const start = isoDate(r.joinedOn) > addDays(today, -730) ? isoDate(r.joinedOn) : addDays(today, -730);
      const months = monthsBetween(start, today);
      const rent = toNum(r.rent);
      let outstanding = 0;
      const unpaid: string[] = [];
      for (const m of months) {
        const paid = r.payments.filter((p) => p.type === "RENT" && p.forMonth && isoDate(p.forMonth).slice(0, 7) === m).reduce((s, p) => s + toNum(p.amount), 0);
        if (paid < rent) {
          outstanding += rent - paid;
          unpaid.push(m);
        }
      }
      const depositPaid = r.payments.filter((p) => p.type === "DEPOSIT").reduce((s, p) => s + toNum(p.amount), 0);
      return { id: r.id, outstanding, unpaid, depositDue: Math.max(0, toNum(r.deposit) - depositPaid), currentPaid: !unpaid.includes(thisMonth) };
    });
  const totalOutstanding = dues.reduce((s, d) => s + d.outstanding + d.depositDue, 0);
  const bedOptions = rooms.flatMap((r) => r.beds.map((b) => ({ id: b.id, label: `Room ${r.number} · Bed ${b.label}`, taken: b.residents.map((x) => x.id), rate: toNum(r.monthlyRate) })));
  const residentOpts = current.map((r) => ({ id: r.id, name: r.name, rent: toNum(r.rent) }));

  const ac = (st: string) => appCounts.find((c) => c.status === st)?._count ?? 0;
  const coll = (t: string) => toNum(monthCollections.find((c) => c.type === t)?._sum.amount);
  const tabs = [
    { key: "applications", label: "Applications", href: "/admin/pg?tab=applications", count: ac("PENDING") || undefined },
    { key: "rooms", label: "Rooms & beds", href: "/admin/pg" },
    { key: "residents", label: "Residents", href: "/admin/pg?tab=residents" },
    { key: "payments", label: "Payments", href: "/admin/pg?tab=payments" },
    { key: "maintenance", label: "Maintenance", href: "/admin/pg?tab=maintenance" },
    { key: "former", label: "Former residents", href: "/admin/pg?tab=former" },
  ];

  return (
    <>
      <PageHeader
        title="PG"
        description="Rooms, beds, residents, rent and maintenance. Deposits are tracked separately from rent income."
        actions={
          <>
            <RoomButton />
            <ResidentButton beds={bedOptions} />
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Occupancy" value={beds ? `${Math.round((occupied / beds) * 100)}%` : "—"} sub={`${occupied} of ${beds} beds occupied`} />
        <Stat label="Vacant beds" value={beds - occupied} sub={`${vacantRooms} room${vacantRooms === 1 ? "" : "s"} with space`} tone={beds - occupied > 0 ? "good" : undefined} />
        <Stat label="Outstanding (rent + deposits)" value={rupees(totalOutstanding)} tone={totalOutstanding ? "bad" : "good"} href="/admin/pg?tab=residents" />
        <Stat label="Rent unpaid this month" value={dues.filter((d) => !d.currentPaid).length} sub="residents" tone={dues.some((d) => !d.currentPaid) ? "warn" : undefined} />
        <Stat label="Applications pending" value={ac("PENDING")} tone={ac("PENDING") ? "warn" : undefined} href="/admin/pg?tab=applications" sub={`${ac("APPROVED")} approved · ${ac("ADMITTED")} admitted · ${ac("REJECTED")} rejected`} />
        <Stat label="Rent collected this month" value={rupees(coll("RENT") + coll("OTHER"))} />
        <Stat label="Advances collected this month" value={rupees(coll("DEPOSIT"))} sub={coll("DEPOSIT_REFUND") ? `${rupees(coll("DEPOSIT_REFUND"))} refunded` : "Held separately from rent"} />
        <Stat label="Total applicants" value={appCounts.reduce((t, c) => t + c._count, 0)} />
      </div>
      <Tabs active={tab} tabs={tabs} />

      {tab === "applications" ? (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {["PENDING", "APPROVED", "ADMITTED", "REJECTED", "ALL"].map((st) => (
              <a key={st} href={`/admin/pg?tab=applications&status=${st}`} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${appStatus === st ? "bg-ink text-ivory" : "bg-paper ring-1 ring-line"}`}>
                {st === "ALL" ? "All" : APPLICATION_STATUS[st].label} {st !== "ALL" ? `(${ac(st)})` : ""}
              </a>
            ))}
            <a href="/stay/apply" target="_blank" className="ml-auto text-[13px] font-semibold text-terracotta">Public form ↗</a>
          </div>
          <Panel padded={false}>
            {applications.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No applications here">Applications submitted on the website&rsquo;s PG admission form appear here for review.</EmptyState>
              </div>
            ) : (
              <Table head={["Ref", "Applicant", "Gender", "Course", "Preference", "Move-in", "Applied", "Status"]}>
                {applications.map((a) => (
                  <tr key={a.id} className="hover:bg-cream/40">
                    <td className={td}>
                      <Link href={`/admin/pg/applications/${a.id}`} className="font-mono text-[13px] font-bold text-terracotta hover:underline">
                        {a.code}
                      </Link>
                    </td>
                    <td className={td}>
                      <p className="font-semibold">{a.fullName}</p>
                      <p className="text-[12px] text-muted">{a.phone}</p>
                    </td>
                    <td className={`${td} text-ink-soft`}>{a.gender.charAt(0) + a.gender.slice(1).toLowerCase()}</td>
                    <td className={`${td} text-[13px] text-ink-soft`}>{a.course ?? "—"}</td>
                    <td className={`${td} text-ink-soft`}>{a.roomPreference ?? "Any"}</td>
                    <td className={`${td} text-ink-soft`}>{a.preferredMoveIn ? fmtDay(a.preferredMoveIn, { day: "numeric", month: "short" }) : "—"}</td>
                    <td className={`${td} text-ink-soft`}>{fmtDay(dateOnly(a.createdAt.toISOString().slice(0, 10)), { day: "numeric", month: "short" })}</td>
                    <td className={td}>
                      <Badge tone={APPLICATION_STATUS[a.status].tone}>{APPLICATION_STATUS[a.status].label}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </>
      ) : tab === "rooms" ? (
        rooms.length === 0 ? (
          <EmptyState title="No rooms yet" action={<RoomButton />}>
            Add each room with its number of beds and rent per bed. The website will show live vacancy.
          </EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rooms.map((r) => (
              <div key={r.id} className={cx("rounded-2xl border bg-paper p-5", r.status === "ACTIVE" ? "border-line" : "border-dashed border-sand opacity-75")}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-extrabold">Room {r.number}</p>
                    <p className="text-[12.5px] text-muted">
                      {r.type} · {ROOM_FOR[r.roomFor]}
                      {r.floor ? ` · Floor ${r.floor}` : ""} · {rupees(r.monthlyRate)}/bed
                    </p>
                  </div>
                  <RoomButton room={{ id: r.id, number: r.number, type: r.type, roomFor: r.roomFor, floor: r.floor, capacity: r.beds.length, monthlyRate: toNum(r.monthlyRate), status: r.status, amenities: r.amenities, notes: r.notes }} />
                </div>
                {r.status !== "ACTIVE" ? <Badge tone="amber" className="mt-2">{r.status.toLowerCase()}</Badge> : null}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {r.beds.map((b) => {
                    const res = b.residents[0];
                    return (
                      <div key={b.id} className={cx("flex items-center gap-2 rounded-xl px-3 py-2 text-[13px]", res ? (res.status === "RESERVED" ? "bg-saffron-soft" : "bg-terracotta-soft") : "bg-leaf-soft")}>
                        <BedDouble className={cx("size-4 shrink-0", res ? "text-terracotta-deep" : "text-leaf")} />
                        <span className="min-w-0">
                          <span className="block font-bold">Bed {b.label}</span>
                          <span className="block truncate text-[12px]">{res ? `${res.name}${res.status === "RESERVED" ? " (reserved)" : ""}` : "Vacant"}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === "residents" || tab === "former" ? (
        <Panel padded={false}>
          {residents.length === 0 ? (
            <div className="p-5">
              <EmptyState title={tab === "former" ? "No former residents" : "No residents yet"}>{tab === "former" ? null : "Add residents and assign them to a bed."}</EmptyState>
            </div>
          ) : (
            <Table head={tab === "former" ? ["Resident", "Stayed", "Rent", "Deposit", "Paid in total", ""] : ["Resident", "Room / bed", "Since", "Rent", "This month", "Outstanding", ""]}>
              {residents.map((r) => {
                const due = dues.find((d) => d.id === r.id);
                const totalPaid = r.payments.filter((p) => p.type !== "DEPOSIT_REFUND").reduce((s, p) => s + toNum(p.amount), 0);
                return (
                  <tr key={r.id}>
                    <td className={td}>
                      <p className="font-semibold">
                        {r.name} {r.status === "RESERVED" ? <Badge tone="amber">reserved</Badge> : null}
                      </p>
                      <p className="text-[12px] text-muted">
                        {r.phone}
                        {r.guardianPhone ? ` · guardian ${r.guardianPhone}` : ""}
                      </p>
                    </td>
                    {tab === "former" ? (
                      <>
                        <td className={`${td} text-[13px] text-ink-soft`}>{fmtDay(r.joinedOn, { month: "short", year: "numeric" })} – {fmtDay(r.leftOn, { month: "short", year: "numeric" })}</td>
                        <td className={`${td} tabular-nums`}>{rupees(r.rent)}</td>
                        <td className={`${td} tabular-nums`}>{rupees(r.deposit)}</td>
                        <td className={`${td} tabular-nums`}>{rupees(totalPaid)}</td>
                        <td className={td} />
                      </>
                    ) : (
                      <>
                        <td className={`${td} text-ink-soft`}>{r.bed ? `${r.bed.room.number} · ${r.bed.label}` : <Badge tone="amber">No bed</Badge>}</td>
                        <td className={`${td} text-[13px] text-ink-soft`}>{fmtDay(r.joinedOn, { day: "numeric", month: "short", year: "2-digit" })}</td>
                        <td className={`${td} tabular-nums`}>{rupees(r.rent)}</td>
                        <td className={td}>{r.status === "ACTIVE" ? <Badge tone={due?.currentPaid ? "green" : "red"}>{due?.currentPaid ? "Paid" : "Due"}</Badge> : "—"}</td>
                        <td className={`${td} tabular-nums`}>
                          {due && due.outstanding + due.depositDue > 0 ? (
                            <span className="font-semibold text-danger" title={`Unpaid months: ${due.unpaid.join(", ")}${due.depositDue ? ` · deposit ₹${due.depositDue}` : ""}`}>
                              {rupees(due.outstanding + due.depositDue)}
                            </span>
                          ) : (
                            <span className="text-leaf">Nil</span>
                          )}
                        </td>
                        <td className={`${td} whitespace-nowrap text-right`}>
                          {due && due.outstanding > 0 ? (
                            <a href={waHref(r.phone, `Hi ${r.name}, a gentle reminder from BK's PG: rent of ₹${due.outstanding} is pending (${due.unpaid.join(", ")}). Thank you!`)} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost", "sm")} title="WhatsApp reminder">
                              <MessageCircle className="size-4 text-leaf" />
                            </a>
                          ) : null}
                          <PgPaymentButton residents={residentOpts} residentId={r.id} />
                          <ResidentButton
                            beds={bedOptions}
                            resident={{ id: r.id, name: r.name, phone: r.phone, email: r.email, guardianName: r.guardianName, guardianPhone: r.guardianPhone, idProofNote: r.idProofNote, bedId: r.bedId, joinedOn: isoDate(r.joinedOn), expectedLeaveOn: isoDate(r.expectedLeaveOn), rent: toNum(r.rent), deposit: toNum(r.deposit), status: r.status, notes: r.notes }}
                          />
                          <MoveOutButton id={r.id} name={r.name} deposit={toNum(r.deposit)} />
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </Table>
          )}
        </Panel>
      ) : null}

      {tab === "payments" ? (
        <Panel
          padded={false}
          title="Payments"
          action={
            <div className="flex items-center gap-3">
              <a href={`/admin/export/pg-payments?from=${addDays(today, -365)}&to=${today}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-terracotta">
                <Download className="size-3.5" /> CSV
              </a>
              <PgPaymentButton residents={residentOpts} />
            </div>
          }
        >
          {payments.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted">No payments recorded.</p>
          ) : (
            <Table head={["Paid on", "Resident", "Type", "For", "Method", "Amount", ""]}>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className={`${td} whitespace-nowrap`}>{fmtDay(p.paidOn)}</td>
                  <td className={`${td} font-medium`}>{p.resident.name}</td>
                  <td className={td}>
                    <Badge tone={p.type === "RENT" ? "green" : p.type === "DEPOSIT" ? "blue" : p.type === "DEPOSIT_REFUND" ? "amber" : "neutral"}>{p.type.replace("_", " ").toLowerCase()}</Badge>
                  </td>
                  <td className={`${td} text-ink-soft`}>{p.forMonth ? fmtDay(p.forMonth, { month: "short", year: "numeric" }) : "—"}</td>
                  <td className={`${td} text-ink-soft`}>{PAYMENT_METHOD[p.method]}</td>
                  <td className={`${td} font-semibold tabular-nums ${p.type === "DEPOSIT_REFUND" ? "text-danger" : ""}`}>
                    {p.type === "DEPOSIT_REFUND" ? "− " : ""}
                    {rupees(p.amount)}
                  </td>
                  <td className={td}>
                    <ActionButton action={deletePgPaymentAction} fields={{ id: p.id }} confirm="Delete this payment?" variant="ghost">
                      Delete
                    </ActionButton>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      ) : null}

      {tab === "maintenance" ? (
        <Panel padded={false} title="Maintenance log" action={<MaintenanceButton rooms={rooms.map((r) => ({ id: r.id, number: r.number }))} />}>
          {maint.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted">No maintenance records.</p>
          ) : (
            <Table head={["Reported", "Room", "Issue", "Cost", "Status", ""]}>
              {maint.map((m) => (
                <tr key={m.id}>
                  <td className={`${td} whitespace-nowrap`}>{fmtDay(m.reportedOn)}</td>
                  <td className={td}>{m.room?.number ?? "Common"}</td>
                  <td className={td}>
                    <p className="font-medium">{m.title}</p>
                    {m.description ? <p className="text-[12px] text-muted">{m.description}</p> : null}
                  </td>
                  <td className={`${td} tabular-nums`}>{m.cost ? rupees(m.cost) : "—"}{m.expenseId ? <span className="ml-1 text-[11px] text-muted">(expense)</span> : null}</td>
                  <td className={td}>
                    <Badge tone={m.status === "DONE" ? "green" : m.status === "IN_PROGRESS" ? "amber" : "red"}>{m.status.replace("_", " ").toLowerCase()}</Badge>
                    {m.resolvedOn ? <span className="ml-1 text-[12px] text-muted">{fmtDay(m.resolvedOn, { day: "numeric", month: "short" })}</span> : null}
                  </td>
                  <td className={td}>
                    <MaintenanceButton rooms={rooms.map((r) => ({ id: r.id, number: r.number }))} item={{ id: m.id, roomId: m.roomId, title: m.title, description: m.description, cost: m.cost ? toNum(m.cost) : null, status: m.status, reportedOn: isoDate(m.reportedOn), hasExpense: !!m.expenseId }} />
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      ) : null}
    </>
  );
}
