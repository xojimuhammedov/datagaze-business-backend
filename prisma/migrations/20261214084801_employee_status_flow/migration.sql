-- AlterEnum
ALTER TYPE "ChecklistStatus" ADD VALUE 'cancelled';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EmployeeStatus" ADD VALUE 'pending_hire';
ALTER TYPE "EmployeeStatus" ADD VALUE 'hire_cancelled';

-- AlterTable
ALTER TABLE "Checklist" ADD COLUMN     "orderId" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "statusBeforeLeave" "EmployeeStatus";

-- AlterTable
ALTER TABLE "SalaryHistory" ADD COLUMN     "note" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Checklist_orderId_key" ON "Checklist"("orderId");

-- AddForeignKey
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
