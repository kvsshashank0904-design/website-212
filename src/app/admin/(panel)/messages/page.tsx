import { Phone, MessageCircle, Mail } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime, telHref, waHref } from "@/lib/format";
import { PageHeader, Panel, Tabs } from "@/components/admin/parts";
import { Badge, EmptyState, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { deleteMessageAction, markMessageAction } from "../bookings/actions";

export const metadata = { title: "Messages" };

const TYPE: Record<string, string> = { GENERAL: "General", CATERING: "Catering", MESS: "Mess enquiry", PG: "PG enquiry" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab = "new" } = await searchParams;
  const [messages, unread] = await Promise.all([
    db.contactMessage.findMany({ where: tab === "all" ? {} : { isRead: false }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.contactMessage.count({ where: { isRead: false } }),
  ]);
  return (
    <>
      <PageHeader title="Messages & enquiries" description="From the contact form and the Mess & PG page." />
      <Tabs
        active={tab}
        tabs={[
          { key: "new", label: "New", href: "/admin/messages", count: unread },
          { key: "all", label: "All", href: "/admin/messages?tab=all" },
        ]}
      />
      {messages.length === 0 ? (
        <EmptyState title={tab === "new" ? "No new messages" : "No messages yet"} />
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <Panel key={m.id} className={m.isRead ? "opacity-75" : ""}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold">{m.name}</p>
                <Badge tone={m.type === "GENERAL" ? "neutral" : "terracotta"}>{TYPE[m.type]}</Badge>
                {!m.isRead ? <Badge tone="amber">New</Badge> : null}
                <span className="ml-auto text-[12.5px] text-muted">{fmtDateTime(m.createdAt)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-[14.5px] text-ink-soft">{m.message}</p>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                <a href={telHref(m.phone)} className={buttonClass("secondary", "sm")}>
                  <Phone className="size-3.5" /> {m.phone}
                </a>
                <a href={waHref(m.phone, `Hi ${m.name}, thank you for contacting BK's Kitchen. `)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                  <MessageCircle className="size-3.5 text-leaf" /> WhatsApp
                </a>
                {m.email ? (
                  <a href={`mailto:${m.email}`} className={buttonClass("secondary", "sm")}>
                    <Mail className="size-3.5" /> {m.email}
                  </a>
                ) : null}
                <span className="ml-auto flex gap-1.5">
                  <ActionButton action={markMessageAction} fields={{ id: m.id, read: m.isRead ? "0" : "1" }}>
                    {m.isRead ? "Mark new" : "Mark handled"}
                  </ActionButton>
                  <ActionButton action={deleteMessageAction} fields={{ id: m.id }} confirm="Delete this message?" variant="ghost">
                    Delete
                  </ActionButton>
                </span>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
