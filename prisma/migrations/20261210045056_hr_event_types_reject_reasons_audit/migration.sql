-- CreateEnum
CREATE TYPE "ApproverKind" AS ENUM ('head', 'hr', 'ceo');

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "rejectComment" TEXT;

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "approvedL1At" TIMESTAMP(3),
ADD COLUMN     "approvedL1ById" UUID,
ADD COLUMN     "approvedL2At" TIMESTAMP(3),
ADD COLUMN     "approvedL2ById" UUID,
ADD COLUMN     "createdById" UUID,
ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedById" UUID,
ADD COLUMN     "title" TEXT;

-- AlterTable
ALTER TABLE "RejectReason" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Vacancy" ADD COLUMN     "closeNote" TEXT;

-- CreateTable
CREATE TABLE "EventFile" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploadedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventTypeConfig" (
    "type" "EventType" NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "l1Approver" "ApproverKind" NOT NULL,
    "l2Approver" "ApproverKind",
    "orderRequired" BOOLEAN NOT NULL,
    "reportDays" INTEGER,
    "docsNote" TEXT,
    "docsRequired" BOOLEAN NOT NULL DEFAULT false,
    "allowBackdate" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventTypeConfig_pkey" PRIMARY KEY ("type")
);

-- CreateIndex
CREATE INDEX "EventFile_eventId_idx" ON "EventFile"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "EventTypeConfig_code_key" ON "EventTypeConfig"("code");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_approvedL1ById_fkey" FOREIGN KEY ("approvedL1ById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_approvedL2ById_fkey" FOREIGN KEY ("approvedL2ById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventFile" ADD CONSTRAINT "EventFile_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventFile" ADD CONSTRAINT "EventFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hodisa turlari sozlamalari (avvalgi EVENT_FLOW + frontend mock qiymatlari)
INSERT INTO "EventTypeConfig" ("type", "name", "code", "color", "l1Approver", "l2Approver", "orderRequired", "reportDays", "docsNote", "docsRequired", "allowBackdate", "isActive", "updatedAt") VALUES
  ('training', 'Trening', 'T', 'blue', 'head', 'ceo', true, 5, 'Sertifikat (ixtiyoriy)', false, false, true, CURRENT_TIMESTAMP),
  ('trip', 'Xizmat safari', 'S', 'violet', 'head', 'ceo', true, 3, 'Chiptalar, cheklar', false, false, true, CURRENT_TIMESTAMP),
  ('day_off', 'Dam olish (otgul)', 'D', 'cyan', 'head', NULL, false, NULL, NULL, false, false, true, CURRENT_TIMESTAMP),
  ('sick', 'Kasallik', 'K', 'red', 'hr', NULL, false, NULL, 'Kasallik varaqasi (majburiy)', true, true, true, CURRENT_TIMESTAMP),
  ('vacation', 'Mehnat ta''tili', 'O', 'green', 'head', 'ceo', true, NULL, NULL, false, false, true, CURRENT_TIMESTAMP)
ON CONFLICT ("type") DO NOTHING;
