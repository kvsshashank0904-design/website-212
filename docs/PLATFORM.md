# BK's management platform — technical guide

This document covers the management platform added on top of the existing website and owner dashboard. That platform spans restaurant orders, inventory, purchasing, staff, attendance, payroll, mess subscriptions, PG admissions, payments, reports and alerts. The audit that led to this work is in [AUDIT.md](AUDIT.md), and deployment is in [DEPLOYMENT.md](DEPLOYMENT.md).

## 1. Architecture

- **Stack:**
  - Next.js 16 (App Router, server components, server actions)
  - React 19 and TypeScript
  - Tailwind 4
  - Prisma 6 on PostgreSQL
  - Recharts for charts
  - zod for validation
- **One app, two faces:**
  - `src/app/(site)` is the public website: menu, ordering, mess registration, PG admission.
  - `src/app/admin/(panel)` is the dashboard.
  - There is no separate API server. Writes are **server actions** (`actions.ts` next to each page), and reads happen in server components.
- **Business rules live in small pure modules** that are unit-tested and have no database access:

  | Module | What it decides |
  |---|---|
  | `src/lib/forecast.ts` | Stock days-remaining, status and re-order quantity |
  | `src/lib/pricing.ts` | Discounts and tax (inclusive or exclusive) |
  | `src/lib/order-rules.ts` | Order status flow and the stock-deduction stage |
  | `src/lib/attendance-calc.ts` | Hours worked, late marks, overtime and time validation |
  | `src/lib/mess-calc.ts` | Fee, paid, refunded and pending amounts; expiry |
  | `src/lib/payroll.ts` | Attendance-based pay and the monthly statement |

- **Database workflows** take a Prisma transaction client:

  | Module | What it does |
  |---|---|
  | `src/lib/inventory.ts` | `applyMovement` is the only way stock changes. It writes a ledger row and handles batches and weighted-average cost. `deductStockForOrder` and `reverseStockForOrder` each run at most once per order. |
  | `src/lib/orders.ts` | `transitionOrder` and `refundOrder` |
  | `src/lib/purchasing.ts` | `receivePurchaseOrder` |
  | `src/lib/mess.ts` | Subscription codes, creation and balance description |
  | `src/lib/alerts.ts` | Live alerts worked out from current data and thresholds |
  | `src/lib/notify.ts` | Stored notifications, plus optional email |
  | `src/lib/rate-limit.ts` | Rate limiting backed by the database, so it works on serverless |

- **Security:**
  - Every dashboard page and every server action checks the role on the server: `requireAdmin`, `requireStaff` or `requirePermission`.
  - Staff accounts can only reach Orders, Kitchen, Menu availability, Bookings, Attendance (today only) and Mess meal counts.
  - Customer and employee personal data (Customers, PG applications, documents, payroll) is **owner-only**.
  - Uploaded documents are stored in the private `PrivateFile` table and served only via `/admin/files/[id]` to the owner.
  - Passwords are hashed with bcrypt. Every change is written to the activity log (`AuditLog`).

## 2. Database changes

The changes come from migrations `20261218100000_management_platform` and `20261218100500_movement_reversal`. They only add things, so no existing data is lost.

| Area | New tables / fields |
|---|---|
| Settings | Tax % and inclusive flag; stock-deduction stage; consumption window; low-stock, re-order and expiry alert days; pending-order alert minutes; shift start and grace minutes; standard hours; overtime on/off and rate; reduce salary for absences (off by default); mess expiry alert days; PG rent due day; mess and PG terms |
| Orders | `SERVED` status; tax %, tax amount and inclusive flag; payment reference; refund amount, reason and date; `inventoryReversedAt` |
| Inventory | `InventoryBatch` (lot, expiry, remaining); `PurchaseOrder` and `PurchaseOrderItem`; a `REVERSAL` movement type; movement → purchase order link |
| Staff | Worker gains employee ID (unique), email, department and shift start. Attendance gains break minutes, late flag and minutes, overtime hours and who marked it. New `AttendanceCorrection` (previous and new values, reason, who, when) and `SalaryAdjustment` (advance, deduction, bonus or overtime, approved by) |
| Mess | `MessSubscription` (code, member, plan snapshot, start and end, fee, status, source, renewal link). Payments gain a type (PAYMENT or REFUND), subscription link and reference. Plans gain meal timings, terms and an availability window |
| PG | `PgApplication` (all admission-form fields, private document file IDs, terms accepted at, review and quote). Resident gains gender, blood group, address, course and emergency contact, plus a link to the application. PG payments gain a reference |
| Platform | `Notification` |

**Database-level guards:**
- one attendance record per person per day;
- one active resident per bed (partial unique index);
- one resident per application;
- CHECK constraints for positive payment amounts, valid subscription dates and fees, PO quantities, batch remaining between 0 and quantity, positive salary adjustments, refunds no larger than the order total, and non-negative breaks.

## 3. Features and how they work

### Inventory (`/admin/inventory`, `/admin/inventory/[id]`)

**Days remaining** = stock ÷ average daily usage.
- **What counts as usage:** kitchen consumption (manual entries plus automatic deductions from dish recipes) plus wastage, minus reversals. Usage is measured over a configurable rolling window (14 days by default) and over the last 7 days.
- **When usage is rising,** the busier rate is used, so the forecast errs toward re-ordering early.
- **When no prediction is shown:** the item has fewer than 3 days of history, has no recent usage, or (for new items) has not been tracked long enough. These show a note instead of a misleading number.
- **Statuses:**

  | Status | Meaning |
  |---|---|
  | Out of stock | No stock left |
  | Low | Below the minimum level, or runs out within the alert days |
  | Re-order soon | Runs out within the cover days |
  | Healthy | Enough stock |
  | No data | No usage history and no minimum level set |

- **Re-order suggestion** = usage × cover days + minimum − stock.
- **Batches and expiry:** purchases can carry an expiry date and lot number. Outgoing stock is taken from the batch that expires first. Expired lots can be written off as wastage.
- **Unit handling:** recipes are defined in each item's own unit, so no unit conversion is needed.
- **CSV export** includes all forecast columns.

### Purchases (`/admin/purchases`)

1. The new-order form is pre-filled with items that need re-ordering and their suggested quantities.
2. The order is saved as a draft or marked ordered.
3. On receiving, you enter the actual quantity, cost and expiry for each line, plus the invoice number, an invoice photo or PDF (stored privately) and optionally an expense.

Receiving adds the stock with batches in one transaction, and the same order cannot be received twice.

### Orders (`/admin/orders`, `/admin/kitchen`)

- **Statuses:** New → Confirmed → Preparing → Ready → Served/Dispatched → Completed. An order can be cancelled from any status before Completed, and statuses only move forward.
- **Ingredient deduction** happens once, when the order reaches the stage set in Settings. Cancelling with "put stock back" writes `REVERSAL` movements, once. The order page shows these stock movements.
- **Tax and discounts** come from Settings, with tax either inclusive or exclusive.
- **Payment:** a transaction ID can be recorded. Partial or full refunds are owner-only and can never exceed the order total.
- **Kitchen display** refreshes every 10 seconds and is available to staff.

### Attendance (`/admin/attendance`)

**Bugs fixed:**
- Switching dates used to carry the previous day's unsaved marks onto the new day, because the register's state was not reset.
- Future dates were allowed.
- There was no check-out/check-in validation.
- Edits to saved entries had no reason and kept no record of the original value.

**How it works now:**
- **Counts:** present, absent, late, half-day, leave, week off/holiday and not marked.
- **Check-in/out:** one-tap check-in and check-out use the current India time. Break minutes are recorded.
- **Late marks** use each person's shift start (or the default) plus the grace minutes.
- **Hours and overtime** are worked out from the recorded times.
- **Who can change what:** staff can only fill in today. Changing a saved value, or anything on a past day, is owner-only, needs a reason, and stores the previous and new values (shown under "Corrections on this day").
- **Inactive staff and joining dates:** inactive staff and dates before the joining date are blocked.
- **CSV export** includes breaks, late marks and overtime.

### Payroll (`/admin/payroll`, `/admin/payroll/[id]`)

- **Monthly statement:** base pay from attendance + overtime + bonus − deductions − advances = net. Pending = net − paid.
- **Absences are not deducted from monthly salaries** unless the owner turns on "reduce monthly salaries for unpaid days".
- **Automatic overtime pay** applies only when enabled.
- **Advances and deductions** are entered and approved by the owner. A deduction needs a reason.
- **Printable statement** shows the payment history, and payments are recorded on it.

### Mess (`/admin/mess`, `/admin/mess/subscriptions/[id]`, public `/mess`)

- **Public flow:** choose a plan → pick a start date (today to +60 days) → enter details → accept the terms. This creates a **Pending** subscription with an `MS-XXXXXXXX` reference.
  - Nothing is marked paid online.
  - Customers can check their status with mobile number + reference (rate-limited).
- **Owner actions:** confirm, record partial payments and refunds (overpaying and over-refunding are blocked), renew, or cancel with a reason. Each subscription has a printable receipt.
- **Statuses** (effective status): Pending, Starts soon, Active, Expired, Cancelled.
- **Dashboard:** active, expiring, expired, awaiting confirmation, registered today, outstanding, customers, and net collections by plan. Searching a mobile number answers "is this customer active?".
- The older member list stays available under "Members".

### PG (`/admin/pg`, `/admin/pg/applications/[id]`, public `/stay/apply`)

- **Admission form** fields: name, mobile, gender, date of birth, blood group, course and college, permanent address, guardian name and number, emergency contact, room preference, move-in date, and optional ID, photo and other documents (private, 4 MB total). The applicant must accept the terms. Only genuinely necessary fields are mandatory.
- **Owner review:** approve with a quoted fee and advance, or reject with a private reason. **Admit** allots a bed and creates the resident; it can also record the advance as a deposit payment, kept apart from rent.
- **Bed allotment checks** (run under a row lock and backed by the database index): the room is active, the bed is vacant, and the room suits the applicant's gender.
- **Dashboard:** application counts by status, occupancy, vacant beds, outstanding rent and advances, and rent vs advance collected this month.

### Payments, Customers, Reports, Alerts

- **`/admin/payments`:** one ledger of money in and out across orders and refunds, mess, PG rent and advances, purchases and expenses, and salaries.
  - It shows method, reference and net amount, with the date range and search.
  - "Pending & dues" lists unpaid orders, mess dues, PG rent and advances, and pending salaries.
- **`/admin/customers`** (owner only): one row per mobile number across orders, mess, PG and bookings, with each customer's history.
- **`/admin/reports`:**
  - **Sales:** net sales, average order, discounts, refunds and cancellations; daily sales and orders by hour; item-wise sales; sales by order type and payment method.
  - **Stock and purchases:** ingredient usage and wastage; purchases by supplier.
  - **Staff:** attendance per person.
  - **Mess and PG:** mess revenue by plan, PG occupancy, collections and applications.
  - The page is printable.
- **`/admin/notifications`:**
  - **Live alerts** with Settings thresholds: orders waiting, served but unpaid orders, attendance not marked, stock out, low or expiring, overdue purchase orders, mess registrations waiting, mess plans expiring, mess dues, PG applications and unpaid PG rent.
  - **Activity feed** of new orders, registrations, applications, bookings and messages.
  - The top alerts also appear on the Overview page.
- **Finance:** restaurant revenue now subtracts refunds, and mess income subtracts mess refunds.

## 4. Server actions and routes ("API")

All writes are server actions that validate input with zod and check roles on the server. The main ones:

| Module | Action | Who |
|---|---|---|
| Orders | `setOrderStatusAction`, `setPaymentAction`, `refundOrderAction`, `createCounterOrderAction` | staff / owner (refund owner-only) |
| Inventory | `recordMovementAction` (with batch/expiry), `discardBatchAction`, item/supplier CRUD | owner |
| Purchases | `createPurchaseOrderAction`, `setPurchaseStatusAction`, `receivePurchaseAction` | owner |
| Attendance | `saveAttendanceAction`, `checkInAction`, `checkOutAction` | staff (today) / owner |
| Payroll | `addAdjustmentAction`, `deleteAdjustmentAction`, `recordSalaryAction` | owner |
| Mess | `createSubscriptionAction`, `subscriptionTxnAction`, `setSubscriptionStatusAction`, `renewSubscriptionAction`, plan/menu/meal count | owner (meal counts: staff) |
| PG | `reviewApplicationAction`, `admitApplicationAction`, rooms/residents/payments | owner |
| Public | `placeOrderAction`, `messJoinAction`, `messStatusAction`, `pgApplyAction`, bookings, contact | public (rate-limited where noted) |
| Alerts | `markNotificationsReadAction` | staff / owner |

**Routes:**
- `GET /admin/export/[kind]` (owner only) downloads CSV. The kinds are `orders`, `finance`, `inventory`, `purchases`, `attendance`, `mess-payments`, `pg-payments`, `salaries` and `expenses`, with `?from=YYYY-MM-DD&to=YYYY-MM-DD`.
- `GET /admin/files/[id]` (owner only) serves private documents and invoices.

## 5. Environment variables

The full list with comments is in `.env.example`. These are new:

| Variable | Needed? | Purpose |
|---|---|---|
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | Email copies of mess registrations and PG applications to the owner. Without them, alerts stay in the dashboard. |
| `NOTIFY_EMAIL` | optional | Where alert emails go (defaults to `ADMIN_EMAIL`). |
| `TEST_DATABASE_URL` | tests only | Database for the integration tests. It must end in `_test`, because the tests wipe it. |

## 6. Migrations

- **Local:** `npm run db:deploy` (that is, `prisma migrate deploy`).
- **Vercel:** `scripts/vercel-build.mjs` runs `prisma migrate deploy` automatically before each build.
- **Order:** apply the migrations before using the new screens. Existing data is untouched.
- **New settings fields** have safe defaults: no tax, deduct at "Preparing", absences not deducted, overtime off.
- **To create future migrations** non-interactively, use the method in [SETUP.md](SETUP.md): `prisma migrate diff` with a shadow database, then `migrate deploy`.

## 7. Tests

**Commands:**

```
npm test                    # unit tests (no database)
npm run test:integration    # needs TEST_DATABASE_URL → a *_test database (wiped on each run)
npm run typecheck && npm run lint && npm run build
```

**Results on 18 Dec 2026:**

| Check | Result |
|---|---|
| Unit tests | **30 / 30 passed** |
| Integration tests (PostgreSQL 16) | **11 / 11 passed** |
| `tsc` | 0 errors |
| ESLint | 0 errors (2 old warnings) |
| `next build` | OK (all routes compiled) |

- **Unit tests (`tests/unit`)** cover forecast edge cases (zero usage, new items, seasonality, below minimum, out of stock, re-order quantity, depletion date), tax, the order status flow and deduction stage, attendance validation, late marks and overtime, mess pending balances and refunds, and payroll (no absence deduction by default, prorating, overtime toggle, the monthly statement).
- **Integration tests (`tests/integration`)** cover:
  - stock deducted exactly once, including when called twice;
  - no deduction before the configured stage;
  - cancelling with restock reverses stock exactly once;
  - invalid status changes are refused;
  - refunds are capped;
  - stock cannot go negative;
  - receiving a purchase order adds stock and a batch with expiry, records the expense, and cannot be repeated;
  - stock is taken from the earliest-expiring batch first;
  - one active resident per bed;
  - one attendance record per person per day;
  - mess partial payments and refunds, expiry, positive amounts and renewal date.
- **Browser walk-through** (on a separate test database with a throwaway admin, made by `scripts/make-test-admin.mjs`):
  - 23 pages load with no server errors;
  - public mess registration → status check shows "awaiting payment";
  - owner confirms → records a ₹1,000 partial payment → pending drops from ₹3,000 to ₹2,000 → overpaying is refused;
  - PG application → no vacant bed is shown when full → admitted to a girls' room with a ₹2,000 advance recorded as a deposit;
  - an attendance correction needs a reason and is logged;
  - switching dates no longer carries unsaved marks;
  - the kitchen display renders.

## 8. Known limitations and blockers

- **Google Form:** the referenced "Student PG Admission/Registration Form" shows "no longer accepting responses", and its questions could not be read without edit access. The in-site admission form was built from the fields listed in the brief. If the original form has more questions, share them and they can be added.
- **Online payment gateway:** not integrated, because no gateway account or keys were provided. All payments are recorded by staff after the money is received, and nothing is marked paid from the browser. A gateway would need a server-side order plus a verified webhook before anything is marked paid.
- **SMS / WhatsApp:** not integrated (no provider credentials). WhatsApp buttons open WhatsApp with a pre-filled message. Email works once Resend is configured.
- **Multi-location stock transfers:** there is only one location, so transfers were not built.
- **Statutory payroll:** PF, ESI and TDS are not calculated. The statements say so.
- **Mess plan prices:** no prices were invented. Plans without a price can't be registered online and show "Ask for price" until the owner sets one.
- **Upload size:** documents are limited to 4 MB total per PG application to stay within hosting request limits.
- **Older mess members:** members recorded before subscriptions existed stay in the "Members" tab. New fees should be recorded against subscriptions so pending balances are exact.
