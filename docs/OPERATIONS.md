# How the numbers work

## Orders

`Pending → Confirmed → Preparing → Ready → Completed`, or `Cancelled` (with a reason).
Completed and Cancelled are **final**. Customers can cancel their own order only while it is Pending.

- Online orders: prices and availability are always taken from the database at the moment of ordering — the browser only sends dish IDs and quantities. Sold-out or paused dishes are rejected. Customers must be signed in; at most 5 open orders per customer.
- Counter orders (Dashboard → Orders → Counter order): for walk-ins, phone and table orders; can be created already Completed & Paid.
- Order items store a **price snapshot**, so later price changes or deleted dishes never alter past orders.

## Stock deduction (no double counting)

- Stock quantity changes **only** through movements: Opening, Purchase, Used in kitchen, Wastage, Recount (adjustment), Return. Each movement stores the change and the balance after it, so the history always explains the current quantity.
- Each dish can have a **recipe** (Menu → flask icon): ingredient quantity per portion.
- When an order becomes **Completed**, ingredients for every dish with a recipe are deducted **once**. Exactly-once is guaranteed by an atomic `UPDATE … WHERE inventoryDeductedAt IS NULL` on the order: concurrent or repeated completions cannot deduct twice, and Completed orders can't be re-opened or cancelled.
- Order deductions may take stock below zero (the food was really cooked) — it then shows as a red alert so the count can be corrected with a Recount. Manual movements can't go below zero.
- Purchases update the item's cost using a **weighted average**. A purchase can also record the matching expense in one step (category “Inventory purchases”), so it isn't entered twice.
- Low-stock alert: quantity ≤ the item's minimum level (set a minimum to enable alerts).

## Finance (Revenue & reports)

| Figure | Definition |
|---|---|
| Restaurant sales | Sum of **Completed** orders, dated by completion time (India time) |
| Mess income | Mess fee payments, by payment date |
| PG income | Rent + other PG charges, by payment date. **Security deposits are excluded** (they are owed back) |
| Operating expenses | All recorded expenses (soft-deleted ones excluded) |
| **Estimated operating profit** | Income − expenses. An estimate, **not net profit**: taxes, loan repayments, depreciation and unrecorded costs aren't included |
| Estimated food cost (COGS) | Value of ingredients deducted for completed orders (dishes with recipes only). Informational — not subtracted again, because purchases are already expenses |
| Inventory value | Σ max(quantity, 0) × average cost |

Salaries recorded under Staff are included in expenses only if you tick “Also record as an expense” (default on).

Exports (CSV, opens in Excel): orders, expenses, daily finance, inventory, attendance, mess payments, PG payments, salaries. Text cells are protected against spreadsheet formula injection.

## Payroll suggestions

Settings → Payroll rules decide how the **suggested** amount on a staff page is calculated:

- Monthly salary: salary ÷ (days in month | 30 | 26) × paid days
- Daily wage: wage × paid days · Hourly: wage × recorded hours
- Paid days = present + half-days × factor + (leave, if paid) + (holidays/week-offs, if paid)

No overtime, fines, advances or statutory deductions are assumed. The owner always enters the amount actually paid; the suggestion is stored next to it for reference. The rules are not legal advice.

## Mess

Members have a plan, a fee and a **next fee due** date. Recording a payment for a period moves the due date to the day after the period ends. “Dues & renewals” lists overdue members and those due within 7 days, with a WhatsApp reminder button (opens WhatsApp with a pre-filled message; nothing is sent automatically).

## PG

Rooms have beds (A, B, C…). A resident is assigned to one bed; the database refuses two active residents in the same bed. Outstanding rent = for each month since joining (max 24 months), rent − rent payments recorded for that month; unpaid deposit is shown separately. Move-out frees the bed and can record a deposit refund.

## Audit log

Owner-only. Records who did what and when for menu & price changes, availability, stock movements, expenses (including deletes, which are soft-deletes), attendance changes, staff profiles & notes, salary/mess/PG payments, residents, rooms, gallery, bookings, settings and accounts — with before/after values where useful.

## Security summary

Server-side role checks on every dashboard page, server action, export and file route · bcrypt (cost 12) passwords · random session tokens stored only as SHA-256 hashes, HTTP-only SameSite cookies · login rate limiting · Zod validation of every input · server-side pricing · image re-encoding & type checks · private attachments in the database · CSV formula-injection protection · security headers (nosniff, frame-options, referrer-policy, permissions-policy) · no secrets in client code · server actions have built-in same-origin (CSRF) protection.
