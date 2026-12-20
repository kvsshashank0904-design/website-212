import Link from "next/link";
import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { computeAlerts } from "@/lib/alerts";
import { fmtDateTime } from "@/lib/format";
import { emailConfigured } from "@/lib/notify";
import { PageHeader, Panel, Note } from "@/components/admin/parts";
import { ActionButton } from "@/components/forms";
import { cx } from "@/components/ui";
import { markNotificationsReadAction } from "./actions";

export const metadata = { title: "Alerts" };

const ICON = { critical: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TONE = { critical: "bg-danger-soft text-danger", warning: "bg-saffron-soft text-[#8a5a12]", info: "bg-cream text-ink-soft" } as const;

export default async function NotificationsPage() {
  const user = await requireStaff();
  const isAdmin = user.role === "ADMIN";
  const [alerts, items] = await Promise.all([
    computeAlerts(isAdmin),
    db.notification.findMany({ where: isAdmin ? {} : { adminOnly: false }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader
        title="Alerts"
        description="Things that need attention now (worked out live from your data and the thresholds in Settings), plus a feed of new orders, registrations and applications."
        actions={
          unread ? (
            <ActionButton action={markNotificationsReadAction} fields={{}} variant="secondary" size="md">
              Mark all as read
            </ActionButton>
          ) : null
        }
      />
      <Panel title="Needs attention" className="mb-6" padded={false}>
        {alerts.length === 0 ? (
          <p className="px-5 py-8 text-center text-[14px] text-leaf">All clear — nothing needs attention right now.</p>
        ) : (
          <ul className="divide-y divide-line">
            {alerts.map((a) => {
              const Icon = ICON[a.severity];
              return (
                <li key={a.key}>
                  <Link href={a.href} className="flex items-start gap-3 px-5 py-3.5 hover:bg-cream/40">
                    <span className={cx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", TONE[a.severity])}>
                      <Icon className="size-4" />
                    </span>
                    <span>
                      <span className="block text-[14.5px] font-semibold">{a.title}</span>
                      {a.body ? <span className="block text-[13px] text-muted">{a.body}</span> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title={`Activity feed${unread ? ` · ${unread} new` : ""}`} padded={false}>
        {items.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13.5px] text-muted">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((n) => (
              <li key={n.id} className={cx("flex items-start gap-3 px-5 py-3", !n.readAt && "bg-terracotta/5")}>
                <span className={cx("mt-2 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-terracotta")} />
                <span className="min-w-0 flex-1">
                  {n.href ? (
                    <Link href={n.href} className="text-[14px] font-semibold hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    <span className="text-[14px] font-semibold">{n.title}</span>
                  )}
                  {n.body ? <span className="block truncate text-[13px] text-muted">{n.body}</span> : null}
                </span>
                <span className="shrink-0 text-[12px] text-muted">{fmtDateTime(n.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {isAdmin ? (
        <div className="mt-6">
          <Note>
            Email alerts: {emailConfigured() ? "on (sent via Resend to the owner email)." : "off — set RESEND_API_KEY and EMAIL_FROM to send email copies of new registrations and applications."} SMS and WhatsApp alerts are not connected (no provider credentials configured); WhatsApp reminder buttons open WhatsApp on your phone instead.
          </Note>
        </div>
      ) : null}
    </>
  );
}
