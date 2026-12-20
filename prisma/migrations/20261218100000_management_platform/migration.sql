-- CreateEnum
CREATE TYPE "StockStage" AS ENUM ('CONFIRMED', 'PREPARING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'ORDERED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('ADVANCE', 'DEDUCTION', 'BONUS', 'OVERTIME');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionSource" AS ENUM ('ONLINE', 'ADMIN');

-- CreateEnum
CREATE TYPE "TxnType" AS ENUM ('PAYMENT', 'REFUND');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'ADMITTED', 'REJECTED', 'WITHDRAWN');

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'SERVED';

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "breakMinutes" INTEGER,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isLate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lateMinutes" INTEGER,
ADD COLUMN     "markedById" TEXT,
ADD COLUMN     "overtimeHours" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "BusinessSettings" ADD COLUMN     "consumptionWindowDays" INTEGER NOT NULL DEFAULT 14,
ADD COLUMN     "expiryAlertDays" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "lateGraceMinutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "messExpiryAlertDays" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "messTerms" TEXT,
ADD COLUMN     "orderPendingAlertMinutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "overtimeEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "overtimeRateMultiplier" DECIMAL(3,2) NOT NULL DEFAULT 1.0,
ADD COLUMN     "payrollProrateAbsences" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pgRentDueDay" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "pgTerms" TEXT,
ADD COLUMN     "reorderCoverDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "shiftStart" TEXT NOT NULL DEFAULT '09:00',
ADD COLUMN     "standardShiftHours" DECIMAL(4,2) NOT NULL DEFAULT 9,
ADD COLUMN     "stockAlertDays" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "stockDeductStage" "StockStage" NOT NULL DEFAULT 'PREPARING',
ADD COLUMN     "taxInclusive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "taxPercent" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "reference" TEXT;

-- AlterTable
ALTER TABLE "InventoryMovement" ADD COLUMN     "purchaseOrderId" TEXT;

-- AlterTable
ALTER TABLE "MessPayment" ADD COLUMN     "reference" TEXT,
ADD COLUMN     "subscriptionId" TEXT,
ADD COLUMN     "type" "TxnType" NOT NULL DEFAULT 'PAYMENT',
ALTER COLUMN "periodStart" DROP NOT NULL,
ALTER COLUMN "periodEnd" DROP NOT NULL;

-- AlterTable
ALTER TABLE "MessPlan" ADD COLUMN     "availableFrom" DATE,
ADD COLUMN     "availableTo" DATE,
ADD COLUMN     "mealTimings" TEXT,
ADD COLUMN     "terms" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "inventoryReversedAt" TIMESTAMP(3),
ADD COLUMN     "paymentRef" TEXT,
ADD COLUMN     "refundAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "refundReason" TEXT,
ADD COLUMN     "refundedAt" TIMESTAMP(3),
ADD COLUMN     "taxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "taxInclusive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "taxPercent" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PgPayment" ADD COLUMN     "reference" TEXT;

-- AlterTable
ALTER TABLE "PgResident" ADD COLUMN     "applicationId" TEXT,
ADD COLUMN     "bloodGroup" TEXT,
ADD COLUMN     "course" TEXT,
ADD COLUMN     "emergencyContact" TEXT,
ADD COLUMN     "gender" "Gender",
ADD COLUMN     "permanentAddress" TEXT;

-- AlterTable
ALTER TABLE "Worker" ADD COLUMN     "department" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "employeeCode" TEXT,
ADD COLUMN     "shiftStart" TEXT;

-- CreateTable
CREATE TABLE "InventoryBatch" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batchCode" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL,
    "remaining" DECIMAL(12,3) NOT NULL,
    "unitCost" DECIMAL(10,2),
    "receivedOn" DATE NOT NULL,
    "expiryDate" DATE,
    "purchaseOrderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "supplierId" TEXT,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "orderedOn" DATE,
    "expectedOn" DATE,
    "receivedOn" DATE,
    "invoiceNumber" TEXT,
    "invoiceFileId" TEXT,
    "notes" TEXT,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "expenseId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitCost" DECIMAL(10,2) NOT NULL,
    "receivedQty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "expiryDate" DATE,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceCorrection" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT,
    "workerId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "previous" JSONB,
    "next" JSONB,
    "reason" TEXT NOT NULL,
    "correctedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryAdjustment" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "month" DATE NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessSubscription" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "planId" TEXT,
    "planName" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "totalFee" DECIMAL(10,2) NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "source" "SubscriptionSource" NOT NULL DEFAULT 'ADMIN',
    "notes" TEXT,
    "renewedFromId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PgApplication" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "gender" "Gender" NOT NULL,
    "dateOfBirth" DATE,
    "bloodGroup" TEXT,
    "guardianName" TEXT NOT NULL,
    "guardianPhone" TEXT NOT NULL,
    "permanentAddress" TEXT NOT NULL,
    "course" TEXT,
    "institution" TEXT,
    "roomPreference" TEXT,
    "preferredMoveIn" DATE,
    "emergencyContact" TEXT,
    "idDocFileId" TEXT,
    "photoFileId" TEXT,
    "otherDocFileId" TEXT,
    "agreedTermsAt" TIMESTAMP(3) NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "quotedRent" DECIMAL(10,2),
    "quotedAdvance" DECIMAL(10,2),
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PgApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "href" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "adminOnly" BOOLEAN NOT NULL DEFAULT true,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InventoryBatch_itemId_expiryDate_idx" ON "InventoryBatch"("itemId", "expiryDate");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_number_key" ON "PurchaseOrder"("number");

-- CreateIndex
CREATE INDEX "PurchaseOrder_status_createdAt_idx" ON "PurchaseOrder"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrderItem_poId_itemId_key" ON "PurchaseOrderItem"("poId", "itemId");

-- CreateIndex
CREATE INDEX "AttendanceCorrection_workerId_date_idx" ON "AttendanceCorrection"("workerId", "date");

-- CreateIndex
CREATE INDEX "SalaryAdjustment_workerId_month_idx" ON "SalaryAdjustment"("workerId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "MessSubscription_code_key" ON "MessSubscription"("code");

-- CreateIndex
CREATE INDEX "MessSubscription_status_endDate_idx" ON "MessSubscription"("status", "endDate");

-- CreateIndex
CREATE INDEX "MessSubscription_memberId_idx" ON "MessSubscription"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "PgApplication_code_key" ON "PgApplication"("code");

-- CreateIndex
CREATE INDEX "PgApplication_status_createdAt_idx" ON "PgApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PgApplication_phone_idx" ON "PgApplication"("phone");

-- CreateIndex
CREATE INDEX "Notification_readAt_createdAt_idx" ON "Notification"("readAt", "createdAt");

-- CreateIndex
CREATE INDEX "MessMember_phone_idx" ON "MessMember"("phone");

-- CreateIndex
CREATE INDEX "MessPayment_subscriptionId_idx" ON "MessPayment"("subscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "PgResident_applicationId_key" ON "PgResident"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "Worker_employeeCode_key" ON "Worker"("employeeCode");

-- AddForeignKey
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "InventoryBatch_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceCorrection" ADD CONSTRAINT "AttendanceCorrection_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceCorrection" ADD CONSTRAINT "AttendanceCorrection_correctedById_fkey" FOREIGN KEY ("correctedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryAdjustment" ADD CONSTRAINT "SalaryAdjustment_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessSubscription" ADD CONSTRAINT "MessSubscription_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "MessMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessSubscription" ADD CONSTRAINT "MessSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MessPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessPayment" ADD CONSTRAINT "MessPayment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "MessSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PgResident" ADD CONSTRAINT "PgResident_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "PgApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Integrity checks
ALTER TABLE "MessPayment" ADD CONSTRAINT "MessPayment_amount_pos" CHECK ("amount" > 0);
ALTER TABLE "PgPayment" ADD CONSTRAINT "PgPayment_amount_pos" CHECK ("amount" > 0);
ALTER TABLE "MessSubscription" ADD CONSTRAINT "MessSubscription_dates" CHECK ("endDate" >= "startDate");
ALTER TABLE "MessSubscription" ADD CONSTRAINT "MessSubscription_fee_nonneg" CHECK ("totalFee" >= 0);
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "POItem_qty_valid" CHECK ("quantity" > 0 AND "receivedQty" >= 0 AND "unitCost" >= 0);
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "Batch_remaining_valid" CHECK ("remaining" >= 0 AND "remaining" <= "quantity");
ALTER TABLE "SalaryAdjustment" ADD CONSTRAINT "SalaryAdjustment_amount_pos" CHECK ("amount" > 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_refund_valid" CHECK ("refundAmount" >= 0 AND "refundAmount" <= "total");
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_break_valid" CHECK ("breakMinutes" IS NULL OR "breakMinutes" >= 0);
