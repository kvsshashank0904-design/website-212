# Status: features, integrations, limitations, testing

## Completed features

**Public website**
- Hero with real logo seal, live “Open now” status from opening hours, staged image reveal and scroll parallax; promise marquee
- Our story (real dining-room photo, mission, facts from data), scroll-driven “A day at BK's” section (breakfast → beverages), house favourites from the database
- Full menu: 28 categories / 205 dishes, sticky category bar with scroll-spy, search, veg-only and “available now” filters, veg/egg marks, sold-out/paused states, floating order bar
- Cart (kept in the browser) → checkout (pickup / delivery / dine-in) with live price & availability reconciliation; server re-prices everything
- Customer accounts: register, sign in/out, profile & address, password change, order history with live status timeline (auto-refresh), cancel while pending, bookings list & cancel
- Table reservations with validation, honeypot and rate limits
- Mess & PG page: timings, rules, plans (or “ask for price”), live vacant beds per room type, facilities, enquiry form
- Gallery with category filter and keyboard lightbox
- Team section (only staff the owner marks public; only name/photo/title/bio exposed)
- Google reviews (live via Places API when configured; honest fallback card otherwise)
- Visit section: map, address, directions, hours table (today highlighted), phones, WhatsApp, contact form
- Footer with business info, menu links, socials, FSSAI number; SEO metadata, Open Graph image, sitemap, robots; mobile-first responsive layout; reduced-motion support

**Owner dashboard**
- Role-based access (owner / staff / customer) enforced server-side; responsive sidebar + mobile drawer
- Overview: today's sales/expenses/estimated profit, inventory value, orders, open orders, stock alerts, attendance, monthly income/expenses, mess dues, PG occupancy, charts, orders in progress, recent activity
- Orders: tabs, date range, search, status workflow, payments, cancellation with reason, timeline, stock-deduction log, printable bill, counter-order builder, auto-refresh
- Menu: one-tap Available / Sold out / Paused, add/edit/delete dishes with photo upload/replace/remove, prices, veg/egg, tags, featured, ordering; categories (groups, order, cover photo, hide); recipes for stock deduction
- Inventory: items, suppliers, opening stock, purchases (weighted average cost, optional linked expense), usage, wastage, recount, returns, low-stock alerts, archive, per-item history, stock value
- Expenses: add/edit, private receipt upload, categories with colours, business unit, recurring + “record next”, soft delete with Deleted tab & restore, filters, search, today/month/year totals, category breakdown, CSV
- Revenue & reports: daily/weekly/monthly/yearly, date ranges, income by stream, expenses, estimated profit, month-over-month, estimated COGS, charts, breakdown table, printable, CSV, plain-language definitions
- Staff: profiles (photo, phone, role, joining date, wage structure + history, emergency contact, notes, active, public profile), attendance calendar, private notes/incidents with attachments, salary suggestion (configurable rules) + payment records
- Attendance: daily register (one-tap statuses, check-in/out, notes, bulk “mark present”), monthly grid with totals, CSV
- Mess: members, plans, fee payments advancing renewal dates, dues & renewals with WhatsApp reminder links, weekly menu, daily meal counts, CSV
- PG: rooms & beds board, residents with bed assignment (DB-guarded), rent/deposit/refund payments, outstanding per month, move-out with deposit refund, maintenance log (optional expense), CSV
- Gallery & photos: multi-upload, replace, caption, category, order, hide, hero selection, delete
- Bookings (confirm/decline/arrived/cancel + call/WhatsApp), Messages (handled/new, delete)
- Settings: business, contact & location, opening hours, ordering/booking switches, website text, payroll rules, accounts (create, role, disable, reset password), change own password
- Activity log with before/after values and filters

## Integrations that need keys / accounts

| Integration | Needed for | Without it |
|---|---|---|
| PostgreSQL (`DATABASE_URL`) | Everything | Required |
| Cloudinary (`CLOUDINARY_*`, `STORAGE_DRIVER=cloudinary`) | Image storage on serverless hosts | Local disk storage (fine on a VPS) |
| Google Places API (`GOOGLE_PLACES_API_KEY` + Place ID in dashboard) | Live Google reviews | “Rate us on Google” card |
| Google Maps Embed API (`GOOGLE_MAPS_EMBED_API_KEY`) | Official map embed | Key-less embed (works) |

## Known limitations / owner to confirm

- **No online payment gateway**: orders are paid at the counter / on delivery (cash, UPI) and marked paid in the dashboard. Razorpay or similar can be added later (requires KYC).
- **No automatic WhatsApp/SMS/email notifications**: reminders and replies use click-to-WhatsApp links; customers watch order status on the order page (auto-refreshing).
- **Dish photos are mostly stock images** supplied by the owner (see docs/ASSETS.md) — replace with real food photos when possible. No photos yet for most of the 205 dishes (menu shows them as text rows).
- **Dish descriptions**: only 9 short, generic descriptions were written for featured dishes; the printed menu has none. Edit freely.
- **To confirm with the owner**: whether menu prices include GST (and GSTIN), delivery area/charges, mess plan prices, PG rooms/rent, staff wages, whether BK's Hotel and BK's Kitchen share opening hours (seeded 7 AM–11 PM daily from the previous build's confirmed info), and Shivakumar's public profile.
- Visual reference video/link mentioned in the brief was **not provided**; the motion design (staged hero reveal, parallax, sticky scroll story, marquee, smooth scrolling) was designed independently and can be tuned to a reference later.
- Single location; English only (Kannada text could be added later). Times are India time.
- Google returns at most 5 reviews per request (Google limitation).
- Local storage driver requires backing up `./storage`.

## Testing checklist

Verified during development (local, Chrome, desktop 1280 px & mobile 375 px) — ✅ = tested end-to-end in the browser:

- ✅ Production build, TypeScript and ESLint clean
- ✅ Register with invalid data shows inline errors and keeps the typed values; valid registration signs in and redirects
- ✅ Add to cart, change quantity; tampered browser price ignored — server charged menu price (₹210)
- ✅ Place order → order page with live status; appears in dashboard
- ✅ Customer cannot open any `/admin` page (redirect), exports or private files (403); owner can't open another user's order via the customer route (404)
- ✅ Wrong admin password rejected; owner sign-in works
- ✅ Stock movement refused when it would go below zero; purchase updates stock, average cost and creates linked expense
- ✅ Recipe added; completing an order deducts stock exactly once even when “Completed” is submitted twice simultaneously
- ✅ Counter order → Preparing → Ready → Completed → paid (UPI)
- ✅ Marking a dish Sold out shows “Sold out” on the home page and menu; checkout blocks it; restoring works
- ✅ Finance totals match hand calculation (income, expenses, profit, COGS, inventory value)
- ✅ PG: room with beds, resident assignment, double-booking a bed refused, rent payment, outstanding = unpaid month + deposit
- ✅ Attendance register saves statuses and computes hours
- ✅ Gallery upload: real photo stored as WebP; fake “.jpg” rejected
- ✅ Expense with receipt: owner can view receipt; anonymous gets 403
- ✅ Public booking → dashboard → confirm
- ✅ All 49 dashboard pages/tabs/exports and public pages return 200 without errors
- ✅ Security headers present; `/media` path traversal rejected
- ✅ Mobile layout: no horizontal scroll; header, hero, dashboard menu rows readable

Before going live, also check on a real phone:

- [ ] Every page on Android Chrome & iOS Safari
- [ ] Upload a photo from the phone camera (HEIC on iPhone is converted when supported; otherwise use “Most compatible” camera setting)
- [ ] Google reviews after adding the key and Place ID
- [ ] Cloudinary uploads if deploying to Vercel
- [ ] Map pin location and “Get directions”
- [ ] Opening hours / “Open now” badge across midnight
- [ ] Staff account limited access (create one in Settings → Accounts and sign in with it)
- [ ] Database & `storage` backup and restore
