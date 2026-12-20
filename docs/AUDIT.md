# Audit — December 2026 (before the management-platform upgrade)

## Architecture found

| Layer | Implementation |
|---|---|
| App | Next.js 16 App Router (TypeScript), server components + server actions; Tailwind 4 |
| Data | PostgreSQL via Prisma 6 (5 migrations), seed with real business data |
| Auth | Own session auth (bcrypt, hashed session tokens, HTTP-only cookies), roles CUSTOMER / STAFF / ADMIN checked server-side |
| Files | Images: local disk / database / Cloudinary drivers; private attachments in DB |
| Deploy | Vercel (`vercel-build`: migrate → seed → build) or any Node host |

Public pages: home, menu + cart/checkout, gallery, mess & PG info, reservations, account. Dashboard: overview, orders, menu, inventory, bookings, expenses, finance, staff, attendance, mess, PG, gallery, reviews, messages, settings, audit log.

## What works (kept)

Authentication & roles, menu management & availability, online/counter orders with server-side pricing, inventory ledger with movement history & weighted cost, expenses with receipts, finance reports, staff profiles & salary records, mess members/plans/payments, PG rooms/beds/residents/rent, gallery, bookings, audit log, CSV exports.

## Problems found

### Attendance (reported as broken)
1. **Wrong data saved after changing date** — the daily register kept the previous day's statuses in client state when navigating to another date; saving then wrote those values onto the new date.
2. Corrections to an existing record need no reason and the original values are only partly logged (bulk first-time marking logs once; edits log, but without reason).
3. Saving for *tomorrow* was allowed.
4. Check-out earlier than check-in was silently treated as an overnight shift (e.g. 17:00 → 09:00 = 16 h).
5. Staff accounts could rewrite any past day.
6. No late-arrival detection, overtime, breaks, employee ID, email or department; dashboard had no “Late” / “Not marked” counts.
7. Attendance could be marked for inactive staff or before the joining date.

### Orders
- Status set lacks *Served / Dispatched*; stock deducted only at *Completed*, not configurable; no inventory reversal on cancellation (completed orders couldn't be cancelled at all); no tax; no refund tracking; no kitchen display; no transaction reference for payments; customer cancellation only.

### Inventory
- No daily-consumption average, days-remaining or depletion date; no batches / expiry; no purchase-order workflow; no replenishment suggestions.

### Mess
- No public registration; no subscription entity (start/end/total/paid/pending); no partial-payment balance, refunds, renewals, or “is this customer active” check.

### PG
- No admission/application workflow, document uploads, approval/rejection, or confirmation; application data (gender, blood group, address, course, emergency contact) not stored.

### Platform
- No notifications/alerts centre; no unified payments view; no customers view; no payroll statements (advances, deductions, overtime); no automated tests.

### Blocker
- The Google Form “Student PG Admission/Registration Form” is **closed to responses**; its questions are not visible publicly. The PG form uses the field list from the client brief; replace/extend fields once the owner shares the original list.

## Plan (executed in this order)

1. Schema migration for all new entities/fields (one migration, additive, no data loss).
2. Inventory: consumption analytics & days-remaining, batches/expiry, purchase orders, reorder suggestions, CSV.
3. Orders: full lifecycle incl. Served, configurable stock-deduction stage with exactly-once deduction and reversal on cancel, tax, refunds, kitchen board, payment references, item-wise analytics.
4. Attendance & payroll: fix register bug, corrections with reason + audit trail, late/overtime/breaks, rules in Settings, payroll statements with advances/deductions/bonus.
5. Mess subscriptions with public registration & balances; PG admissions with uploads, review, room allocation.
6. Notifications centre, unified payments, customers, reports, dashboard.
7. Automated tests (unit + database integration), browser checks, docs.

---

**Status (18 Dec 2026):** all seven steps are implemented and verified. See [PLATFORM.md](PLATFORM.md) for how everything works, the test results and the known limitations.
