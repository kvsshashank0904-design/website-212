import Link from "next/link";
import { notFound } from "next/navigation";
import { Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fmtDay, fmtDateTime, isoDate, qty, rupees, toNum, todayISO } from "@/lib/format";
import { PO_STATUS } from "@/lib/labels";
import { PageHeader, Panel, Table, td } from "@/components/admin/parts";
import { Badge } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { ReceiveForm } from "./receive-form";
import { setPurchaseStatusAction } from "../actions";

export const metadata = { title: "Purchase order" };

export default async function PurchaseDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: { supplier: true, lines: { include: { item: { select: { id: true, name: true, unit: true } } } } },
  });
  if (!po) notFound();
  const open = po.status === "DRAFT" || po.status === "ORDERED";
  const creator = po.createdById ? await db.user.findUnique({ where: { id: po.createdById }, select: { name: true } }) : null;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/purchases", label: "Purchases" }}
        title={`Purchase order #${po.number}`}
        description={`${po.supplier?.name ?? "No supplier"} · created ${fmtDateTime(po.createdAt)}${creator ? ` by ${creator.name}` : ""}`}
        actions={
          <>
            <Badge tone={PO_STATUS[po.status].tone} className="h-8 px-3 text-[13px]">
              {PO_STATUS[po.status].label}
            </Badge>
            {po.status === "DRAFT" ? (
              <ActionButton action={setPurchaseStatusAction} fields={{ id: po.id, to: "ORDERED" }} variant="secondary" size="md">
                Mark ordered
              </ActionButton>
            ) : null}
            {open ? (
              <ActionButton action={setPurchaseStatusAction} fields={{ id: po.id, to: "CANCELLED" }} confirm="Cancel this purchase order?" variant="ghost" size="md">
                Cancel
              </ActionButton>
            ) : null}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Items" padded={false}>
          <Table head={["Item", "Ordered", "Received", "Cost / unit", "Expiry", "Line total"]}>
            {po.lines.map((l) => (
              <tr key={l.id}>
                <td className={td}>
                  <Link href={`/admin/inventory/${l.item.id}`} className="font-semibold hover:underline">
                    {l.item.name}
                  </Link>
                </td>
                <td className={`${td} tabular-nums`}>
                  {qty(l.quantity)} {l.item.unit}
                </td>
                <td className={`${td} tabular-nums`}>{po.status === "RECEIVED" ? `${qty(l.receivedQty)} ${l.item.unit}` : "—"}</td>
                <td className={`${td} tabular-nums`}>{rupees(l.unitCost, true)}</td>
                <td className={`${td} text-ink-soft`}>{l.expiryDate ? fmtDay(l.expiryDate, { day: "numeric", month: "short" }) : "—"}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{rupees(toNum(po.status === "RECEIVED" ? l.receivedQty : l.quantity) * toNum(l.unitCost), true)}</td>
              </tr>
            ))}
          </Table>
          <div className="flex justify-between border-t border-line px-5 py-4">
            <span className="font-bold">{po.status === "RECEIVED" ? "Received value" : "Order total"}</span>
            <span className="text-2xl font-extrabold tabular-nums">{rupees(po.total, true)}</span>
          </div>
        </Panel>
        <div className="space-y-6">
          <Panel title="Details">
            <dl className="space-y-2 text-[14px]">
              <div className="flex justify-between gap-4"><dt className="text-muted">Ordered on</dt><dd>{po.orderedOn ? fmtDay(po.orderedOn) : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Expected</dt><dd>{po.expectedOn ? fmtDay(po.expectedOn) : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Received on</dt><dd>{po.receivedOn ? fmtDay(po.receivedOn) : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Invoice no.</dt><dd>{po.invoiceNumber ?? "—"}</dd></div>
              {po.supplier?.phone ? <div className="flex justify-between gap-4"><dt className="text-muted">Supplier phone</dt><dd>{po.supplier.phone}</dd></div> : null}
            </dl>
            {po.invoiceFileId ? (
              <a href={`/admin/files/${po.invoiceFileId}`} target="_blank" className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-terracotta">
                <Paperclip className="size-4" /> View invoice
              </a>
            ) : null}
            {po.expenseId ? <p className="mt-3 text-[13px] text-muted">Recorded as an expense (Inventory purchases).</p> : null}
            {po.notes ? <p className="mt-3 rounded-xl bg-cream/60 p-3 text-[13.5px]">{po.notes}</p> : null}
          </Panel>
          {open ? (
            <Panel title="Receive goods">
              <ReceiveForm
                id={po.id}
                today={todayISO()}
                lines={po.lines.map((l) => ({ id: l.id, name: l.item.name, unit: l.item.unit, quantity: toNum(l.quantity), unitCost: toNum(l.unitCost), expiry: l.expiryDate ? isoDate(l.expiryDate) : "" }))}
              />
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
