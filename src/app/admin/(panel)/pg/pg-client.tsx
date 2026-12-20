"use client";

import { Plus, Pencil, IndianRupee, LogOut, Wrench } from "lucide-react";
import { ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { todayISO } from "@/lib/format";
import { moveOutAction, recordPgPaymentAction, saveMaintenanceAction, saveResidentAction, saveRoomAction } from "./actions";

type Room = { id: string; number: string; type: string; roomFor: string; floor: string | null; capacity: number; monthlyRate: number; status: string; amenities: string[]; notes: string | null };

export function RoomButton({ room }: { room?: Room }) {
  return (
    <Dialog
      title={room ? `Room ${room.number}` : "Add room"}
      trigger={(open) =>
        room ? (
          <Button size="sm" variant="ghost" onClick={open} aria-label="Edit room">
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <Button variant="secondary" onClick={open}>
            <Plus className="size-4" /> Room
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveRoomAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          {room ? <input type="hidden" name="id" value={room.id} /> : null}
          <FormField name="number" label="Room number">
            <Input name="number" defaultValue={room?.number} placeholder="101" />
          </FormField>
          <FormField name="type" label="Room type">
            <Input name="type" defaultValue={room?.type ?? "2 sharing"} list="room-types" />
          </FormField>
          <datalist id="room-types">
            {["Single", "2 sharing", "3 sharing", "4 sharing"].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <FormField name="roomFor" label="For">
            <Select name="roomFor" defaultValue={room?.roomFor ?? "ANY"}>
              <option value="BOYS">Boys</option>
              <option value="GIRLS">Girls</option>
              <option value="ANY">Any</option>
            </Select>
          </FormField>
          <FormField name="floor" label="Floor">
            <Input name="floor" defaultValue={room?.floor ?? ""} />
          </FormField>
          <FormField name="capacity" label="Number of beds" hint={room ? "Reducing only removes empty beds" : undefined}>
            <Input name="capacity" type="number" min={1} max={12} defaultValue={room?.capacity ?? 2} />
          </FormField>
          <FormField name="monthlyRate" label="Rent per bed / month (₹)">
            <Input name="monthlyRate" type="number" min={0} defaultValue={room?.monthlyRate ?? ""} />
          </FormField>
          <FormField name="status" label="Status">
            <Select name="status" defaultValue={room?.status ?? "ACTIVE"}>
              <option value="ACTIVE">Active</option>
              <option value="MAINTENANCE">Under maintenance</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </FormField>
          <FormField name="amenities" label="Amenities" hint="Comma separated">
            <Input name="amenities" defaultValue={room?.amenities.join(", ")} placeholder="Attached bathroom, study table" />
          </FormField>
          <FormField name="notes" label="Notes" className="sm:col-span-2">
            <Input name="notes" defaultValue={room?.notes ?? ""} />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Save room</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

type Bed = { id: string; label: string; taken: string[]; rate: number };
type Resident = { id: string; name: string; phone: string; email: string | null; guardianName: string | null; guardianPhone: string | null; idProofNote: string | null; bedId: string | null; joinedOn: string; expectedLeaveOn: string; rent: number; deposit: number; status: string; notes: string | null };

export function ResidentButton({ beds, resident }: { beds: Bed[]; resident?: Resident }) {
  const available = beds.filter((b) => b.taken.length === 0 || (resident && b.taken.includes(resident.id)));
  return (
    <Dialog
      title={resident ? `Edit ${resident.name}` : "Add resident"}
      wide
      trigger={(open) =>
        resident ? (
          <Button size="sm" variant="ghost" onClick={open} aria-label="Edit resident">
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <Button onClick={open}>
            <Plus className="size-4" /> Resident
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveResidentAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          {resident ? <input type="hidden" name="id" value={resident.id} /> : null}
          <FormField name="name" label="Name">
            <Input name="name" defaultValue={resident?.name} />
          </FormField>
          <FormField name="phone" label="Mobile">
            <Input name="phone" type="tel" defaultValue={resident?.phone} />
          </FormField>
          <FormField name="guardianName" label="Parent / guardian">
            <Input name="guardianName" defaultValue={resident?.guardianName ?? ""} />
          </FormField>
          <FormField name="guardianPhone" label="Guardian phone">
            <Input name="guardianPhone" type="tel" defaultValue={resident?.guardianPhone ?? ""} />
          </FormField>
          <FormField name="bedId" label="Room & bed">
            <Select name="bedId" defaultValue={resident?.bedId ?? ""}>
              <option value="">Not assigned yet</option>
              {available.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} (₹{b.rate})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="status" label="Status">
            <Select name="status" defaultValue={resident?.status ?? "ACTIVE"}>
              <option value="ACTIVE">Staying</option>
              <option value="RESERVED">Reserved (moving in soon)</option>
            </Select>
          </FormField>
          <FormField name="joinedOn" label="Move-in date">
            <Input name="joinedOn" type="date" defaultValue={resident?.joinedOn ?? todayISO()} />
          </FormField>
          <FormField name="expectedLeaveOn" label="Expected departure">
            <Input name="expectedLeaveOn" type="date" defaultValue={resident?.expectedLeaveOn} />
          </FormField>
          <FormField name="rent" label="Monthly rent (₹)">
            <Input name="rent" type="number" min={0} defaultValue={resident?.rent ?? ""} />
          </FormField>
          <FormField name="deposit" label="Security deposit (₹)">
            <Input name="deposit" type="number" min={0} defaultValue={resident?.deposit ?? 0} />
          </FormField>
          <FormField name="email" label="Email">
            <Input name="email" type="email" defaultValue={resident?.email ?? ""} />
          </FormField>
          <FormField name="idProofNote" label="ID verified" hint="e.g. “Aadhaar seen 12 Jan” — don't type ID numbers">
            <Input name="idProofNote" defaultValue={resident?.idProofNote ?? ""} />
          </FormField>
          <FormField name="notes" label="Notes" className="sm:col-span-2">
            <Textarea name="notes" rows={2} defaultValue={resident?.notes ?? ""} />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Save resident</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function MoveOutButton({ id, name, deposit }: { id: string; name: string; deposit: number }) {
  return (
    <Dialog title={`Move out ${name}`} trigger={(open) => <Button size="sm" variant="ghost" onClick={open} title="Move out"><LogOut className="size-3.5" /></Button>}>
      {(close) => (
        <ActionForm action={moveOutAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <FormField name="leftOn" label="Move-out date">
            <Input name="leftOn" type="date" defaultValue={todayISO()} />
          </FormField>
          <FormField name="depositRefund" label="Deposit refunded (₹)" hint={`Deposit on record: ₹${deposit}`}>
            <Input name="depositRefund" type="number" min={0} defaultValue={deposit || ""} />
          </FormField>
          <FormField name="method" label="Refund method">
            <Select name="method" defaultValue="CASH">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="OTHER">Other</option>
            </Select>
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton variant="danger">Confirm move-out</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function PgPaymentButton({ residents, residentId }: { residents: { id: string; name: string; rent: number }[]; residentId?: string }) {
  const r = residents.find((x) => x.id === residentId);
  return (
    <Dialog
      title={r ? `Payment · ${r.name}` : "Record payment"}
      trigger={(open) =>
        residentId ? (
          <Button size="sm" variant="secondary" onClick={open}>
            <IndianRupee className="size-3.5" /> Pay
          </Button>
        ) : (
          <Button size="sm" onClick={open}>
            <Plus className="size-3.5" /> Payment
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={recordPgPaymentAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          <FormField name="residentId" label="Resident" className="sm:col-span-2">
            <Select name="residentId" defaultValue={residentId}>
              {residents.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="type" label="Type">
            <Select name="type" defaultValue="RENT">
              <option value="RENT">Rent</option>
              <option value="DEPOSIT">Security deposit</option>
              <option value="OTHER">Other charge</option>
              <option value="DEPOSIT_REFUND">Deposit refund (paid out)</option>
            </Select>
          </FormField>
          <FormField name="amount" label="Amount (₹)">
            <Input name="amount" type="number" min={0} defaultValue={r?.rent ?? ""} />
          </FormField>
          <FormField name="forMonth" label="Rent for month">
            <Input name="forMonth" type="month" defaultValue={todayISO().slice(0, 7)} />
          </FormField>
          <FormField name="paidOn" label="Paid on">
            <Input name="paidOn" type="date" defaultValue={todayISO()} />
          </FormField>
          <FormField name="method" label="Method">
            <Select name="method" defaultValue="UPI">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="CARD">Card</option>
              <option value="OTHER">Other</option>
            </Select>
          </FormField>
          <FormField name="reference" label="Transaction ID / receipt no.">
            <Input name="reference" />
          </FormField>
          <FormField name="notes" label="Notes">
            <Input name="notes" />
          </FormField>
          <div className="sm:col-span-2">
            <SubmitButton>Record payment</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function MaintenanceButton({ rooms, item }: { rooms: { id: string; number: string }[]; item?: { id: string; roomId: string | null; title: string; description: string | null; cost: number | null; status: string; reportedOn: string; hasExpense: boolean } }) {
  return (
    <Dialog
      title={item ? "Update maintenance" : "Log maintenance"}
      trigger={(open) =>
        item ? (
          <Button size="sm" variant="ghost" onClick={open} aria-label="Edit">
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <Button size="sm" onClick={open}>
            <Wrench className="size-3.5" /> Log issue
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveMaintenanceAction} onSuccess={close} className="grid gap-4 sm:grid-cols-2">
          {item ? <input type="hidden" name="id" value={item.id} /> : null}
          <FormField name="title" label="Issue" className="sm:col-span-2">
            <Input name="title" defaultValue={item?.title} placeholder="Geyser not heating" />
          </FormField>
          <FormField name="roomId" label="Room">
            <Select name="roomId" defaultValue={item?.roomId ?? ""}>
              <option value="">Common area</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.number}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="reportedOn" label="Reported on">
            <Input name="reportedOn" type="date" defaultValue={item?.reportedOn ?? todayISO()} />
          </FormField>
          <FormField name="status" label="Status">
            <Select name="status" defaultValue={item?.status ?? "OPEN"}>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="DONE">Done</option>
            </Select>
          </FormField>
          <FormField name="cost" label="Cost (₹)">
            <Input name="cost" type="number" min={0} defaultValue={item?.cost ?? ""} />
          </FormField>
          <FormField name="description" label="Details" className="sm:col-span-2">
            <Textarea name="description" rows={2} defaultValue={item?.description ?? ""} />
          </FormField>
          {!item?.hasExpense ? <Checkbox name="recordExpense" label="Record the cost as an expense (Maintenance)" className="sm:col-span-2" /> : null}
          <div className="sm:col-span-2">
            <SubmitButton>Save</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Dialog>
  );
}
