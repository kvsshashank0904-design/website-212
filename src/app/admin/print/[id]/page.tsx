import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDateTime, rupees } from "@/lib/format";
import { PrintButton } from "@/components/admin/print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bill", robots: { index: false } };

export default async function PrintBill({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("orders");
  const { id } = await params;
  const [o, s] = await Promise.all([db.order.findUnique({ where: { id }, include: { items: true } }), getSettings()]);
  if (!o) notFound();
  return (
    <div className="mx-auto max-w-[340px] bg-white p-5 font-mono text-[12.5px] text-black">
      <div className="text-center">
        <p className="text-[15px] font-bold">{s.brandName}</p>
        <p>{s.addressLine}, {s.city}</p>
        <p>Ph: {s.phonePrimary}</p>
        {s.fssaiNumber ? <p>FSSAI: {s.fssaiNumber}</p> : null}
        {s.gstin ? <p>GSTIN: {s.gstin}</p> : null}
      </div>
      <hr className="my-2 border-dashed border-black" />
      <p>Bill #{o.number} · {fmtDateTime(o.createdAt)}</p>
      <p>{o.customerName}</p>
      <hr className="my-2 border-dashed border-black" />
      {o.items.map((i) => (
        <div key={i.id} className="flex justify-between gap-2">
          <span>
            {i.quantity} × {i.name}
          </span>
          <span>{rupees(i.lineTotal)}</span>
        </div>
      ))}
      <hr className="my-2 border-dashed border-black" />
      {Number(o.discount) > 0 ? (
        <div className="flex justify-between">
          <span>Discount</span>
          <span>− {rupees(o.discount)}</span>
        </div>
      ) : null}
      {Number(o.taxAmount) > 0 ? (
        <div className="flex justify-between">
          <span>
            Tax {Number(o.taxPercent)}%{o.taxInclusive ? " (incl.)" : ""}
          </span>
          <span>{rupees(o.taxAmount, true)}</span>
        </div>
      ) : null}
      <div className="flex justify-between text-[14px] font-bold">
        <span>TOTAL</span>
        <span>{rupees(o.total)}</span>
      </div>
      <p className="mt-1">Payment: {o.paymentStatus}{o.paymentMethod ? ` (${o.paymentMethod})` : ""}{o.paymentRef ? ` · Ref ${o.paymentRef}` : ""}</p>
      {Number(o.refundAmount) > 0 ? <p>Refunded: {rupees(o.refundAmount, true)}</p> : null}
      <hr className="my-2 border-dashed border-black" />
      <p className="text-center">Thank you! Visit again.</p>
      <div className="no-print mt-4 text-center">
        <PrintButton />
      </div>
    </div>
  );
}
