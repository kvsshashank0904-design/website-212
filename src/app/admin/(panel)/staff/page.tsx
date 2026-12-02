import Link from "next/link";
import { UserRound, Globe } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { dateOnly, monthStart, rupees, todayISO } from "@/lib/format";
import { WAGE_TYPE } from "@/lib/labels";
import { PageHeader, Tabs } from "@/components/admin/parts";
import { Badge, EmptyState } from "@/components/ui";
import { WorkerButton } from "./worker-form";

export const metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab = "active" } = await searchParams;
  const today = todayISO();
  const workers = await db.worker.findMany({
    where: { isActive: tab !== "inactive" },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      photo: { select: { thumbUrl: true, url: true } },
      attendance: { where: { date: { gte: dateOnly(monthStart(today)), lte: dateOnly(today) } }, select: { status: true, date: true } },
      _count: { select: { logs: true } },
    },
  });
  const counts = await db.worker.groupBy({ by: ["isActive"], _count: true });
  const n = (b: boolean) => counts.find((c) => c.isActive === b)?._count ?? 0;

  return (
    <>
      <PageHeader title="Staff" description="Profiles, wages, attendance, notes and payments. Worker records are private to the owner." actions={<WorkerButton />} />
      <Tabs
        active={tab}
        tabs={[
          { key: "active", label: "Active", href: "/admin/staff", count: n(true) },
          { key: "inactive", label: "Former / inactive", href: "/admin/staff?tab=inactive", count: n(false) },
        ]}
      />
      {workers.length === 0 ? (
        <EmptyState title="No staff here" action={<WorkerButton />}>
          Add each worker to track attendance and payments.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {workers.map((w) => {
            const today_ = w.attendance.find((a) => a.date.getTime() === dateOnly(today).getTime());
            const present = w.attendance.filter((a) => a.status === "PRESENT").length + w.attendance.filter((a) => a.status === "HALF_DAY").length / 2;
            return (
              <Link key={w.id} href={`/admin/staff/${w.id}`} className="flex gap-4 rounded-2xl border border-line bg-paper p-4 transition hover:border-ink/25">
                <div className="size-16 shrink-0 overflow-hidden rounded-2xl bg-cream">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {w.photo ? <img src={w.photo.thumbUrl ?? w.photo.url} alt="" className="size-full object-cover" /> : <UserRound className="m-auto mt-4 size-8 text-sand" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-bold">
                    <span className="truncate">{w.name}</span>
                    {w.isPublic ? <Globe className="size-3.5 shrink-0 text-leaf" aria-label="Shown on website" /> : null}
                  </p>
                  <p className="text-[13px] text-muted">{w.role}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={today_ ? (today_.status === "PRESENT" ? "green" : today_.status === "ABSENT" ? "red" : "amber") : "neutral"}>{today_ ? `Today: ${today_.status.replace("_", " ").toLowerCase()}` : "Not marked today"}</Badge>
                    <Badge>{present} days this month</Badge>
                  </p>
                  <p className="mt-2 text-[12.5px] text-muted">
                    {Number(w.wageRate) ? `${WAGE_TYPE[w.wageType]} · ${rupees(w.wageRate)}` : "Wage not set"}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
