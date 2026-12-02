-- A bed can be held by at most one ACTIVE or RESERVED resident.
CREATE UNIQUE INDEX "PgResident_one_active_per_bed"
  ON "PgResident" ("bedId")
  WHERE "bedId" IS NOT NULL AND "status" IN ('ACTIVE', 'RESERVED');

-- Money and stock sanity checks
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_price_nonneg" CHECK ("price" >= 0);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_pos" CHECK ("amount" > 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_qty_pos" CHECK ("quantity" > 0);
ALTER TABLE "PgRoom" ADD CONSTRAINT "PgRoom_rate_nonneg" CHECK ("monthlyRate" >= 0);
ALTER TABLE "MessMember" ADD CONSTRAINT "MessMember_fee_nonneg" CHECK ("monthlyFee" >= 0);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_party_pos" CHECK ("partySize" > 0 AND "partySize" <= 200);
