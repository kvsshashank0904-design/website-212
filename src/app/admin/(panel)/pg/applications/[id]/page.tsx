import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Phone } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime, fmtDay, isoDate, telHref, toNum, todayISO } from "@/lib/format";
import { APPLICATION_STATUS, ROOM_FOR } from "@/lib/labels";
import { PageHeader, Panel } from "@/components/admin/parts";
import { Badge, buttonClass } from "@/components/ui";
import { AdmitForm, ReviewForm } from "./review-forms";

export const metadata = { title: "PG application" };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const app = await db.pgApplication.findUnique({ where: { id }, include: { resident: { select: { id: true, name: true } } } });
  if (!app) notFound();
  const reviewer = app.reviewedById ? await db.user.findUnique({ where: { id: app.reviewedById }, select: { name: true } }) : null;
  const open = app.status === "PENDING" || app.status === "APPROVED";
  const rooms = open
    ? await db.pgRoom.findMany({
        where: { status: "ACTIVE", ...(app.gender === "MALE" ? { roomFor: { in: ["BOYS", "ANY"] } } : app.gender === "FEMALE" ? { roomFor: { in: ["GIRLS", "ANY"] } } : {}) },
        orderBy: { number: "asc" },
        include: { beds: { orderBy: { label: "asc" }, include: { _count: { select: { residents: { where: { status: { in: ["ACTIVE", "RESERVED"] } } } } } } } },
      })
    : [];
  const vacant = rooms
    .sort((a, b) => Number(b.type === app.roomPreference) - Number(a.type === app.roomPreference))
    .flatMap((r) => r.beds.filter((b) => b._count.residents === 0).map((b) => ({ id: b.id, label: `Room ${r.number} · Bed ${b.label} · ${r.type} · ${ROOM_FOR[r.roomFor]}`, rate: toNum(r.monthlyRate) })));
  const docs = [
    ["ID proof", app.idDocFileId],
    ["Photo", app.photoFileId],
    ["Other document", app.otherDocFileId],
  ] as const;
  const row = (k: string, v: React.ReactNode) => (
    <>
      <dt className="text-muted">{k}</dt>
      <dd>{v || "—"}</dd>
    </>
  );

  return (
    <>
      <PageHeader
        back={{ href: "/admin/pg?tab=applications", label: "PG applications" }}
        title={`${app.fullName} · ${app.code}`}
        description={`Applied ${fmtDateTime(app.createdAt)} · accepted terms ${fmtDateTime(app.agreedTermsAt)}`}
        actions={
          <>
            <Badge tone={APPLICATION_STATUS[app.status].tone} className="h-8 px-3 text-[13px]">
              {APPLICATION_STATUS[app.status].label}
            </Badge>
            <a href={telHref(app.phone)} className={buttonClass("secondary")}>
              <Phone className="size-4" /> {app.phone}
            </a>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Panel title="Applicant">
            <dl className="grid grid-cols-[150px_1fr] gap-x-4 gap-y-2 text-[14px]">
              {row("Gender", app.gender.charAt(0) + app.gender.slice(1).toLowerCase())}
              {row("Date of birth", app.dateOfBirth ? fmtDay(app.dateOfBirth) : null)}
              {row("Blood group", app.bloodGroup)}
              {row("Email", app.email)}
              {row("Course", app.course)}
              {row("Institution", app.institution)}
              {row("Permanent address", <span className="whitespace-pre-line">{app.permanentAddress}</span>)}
              {row("Guardian", `${app.guardianName} · ${app.guardianPhone}`)}
              {row("Emergency contact", app.emergencyContact)}
              {row("Room preference", app.roomPreference)}
              {row("Preferred move-in", app.preferredMoveIn ? fmtDay(app.preferredMoveIn) : null)}
            </dl>
          </Panel>
          <Panel title="Documents (private)">
            <div className="flex flex-wrap gap-2">
              {docs.map(([label, fid]) =>
                fid ? (
                  <a key={label} href={`/admin/files/${fid}`} target="_blank" className={buttonClass("secondary", "sm")}>
                    <FileText className="size-4" /> {label}
                  </a>
                ) : (
                  <span key={label} className="rounded-lg bg-cream px-3 py-1.5 text-[12.5px] text-muted">
                    {label}: not uploaded
                  </span>
                ),
              )}
            </div>
          </Panel>
          {app.reviewedAt ? (
            <Panel title="Review">
              <p className="text-[14px]">
                {APPLICATION_STATUS[app.status].label} by {reviewer?.name ?? "—"} on {fmtDateTime(app.reviewedAt)}
              </p>
              {app.quotedRent !== null ? <p className="text-[14px]">Monthly fee ₹{toNum(app.quotedRent)} · advance ₹{toNum(app.quotedAdvance)}</p> : null}
              {app.reviewNote ? <p className="mt-2 rounded-xl bg-cream/60 p-3 text-[13.5px]">{app.reviewNote}</p> : null}
              {app.resident ? (
                <p className="mt-2 text-[14px]">
                  Resident record:{" "}
                  <Link href="/admin/pg?tab=residents" className="font-semibold text-terracotta">
                    {app.resident.name}
                  </Link>
                </p>
              ) : null}
            </Panel>
          ) : null}
        </div>
        {open ? (
          <div className="space-y-6">
            <Panel title="1 · Review">
              <ReviewForm id={app.id} rent={app.quotedRent === null ? null : toNum(app.quotedRent)} advance={app.quotedAdvance === null ? null : toNum(app.quotedAdvance)} />
            </Panel>
            <Panel title="2 · Admit & allot bed">
              <AdmitForm
                id={app.id}
                beds={vacant}
                today={todayISO()}
                rent={app.quotedRent === null ? null : toNum(app.quotedRent)}
                advance={app.quotedAdvance === null ? null : toNum(app.quotedAdvance)}
                preferredMoveIn={app.preferredMoveIn ? isoDate(app.preferredMoveIn) : null}
              />
              <p className="mt-3 text-[12px] text-muted">Only vacant beds in active rooms that match the applicant&rsquo;s gender are listed. The bed is re-checked when you submit.</p>
            </Panel>
          </div>
        ) : null}
      </div>
    </>
  );
}
