-- AlterEnum
ALTER TYPE "InboundStatus" ADD VALUE IF NOT EXISTS 'processed';
ALTER TYPE "InboundStatus" ADD VALUE IF NOT EXISTS 'ignored';

-- AlterTable
ALTER TABLE "InboundMessage" ADD COLUMN     "candidateId" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "applicationId" TEXT;

-- CreateIndex
CREATE INDEX "Order_applicationId_idx" ON "Order"("applicationId");

-- AddForeignKey
ALTER TABLE "InboundMessage" ADD CONSTRAINT "InboundMessage_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;
