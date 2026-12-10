-- DropForeignKey
ALTER TABLE "Deal" DROP CONSTRAINT "Deal_lostReasonId_fkey";

-- DropForeignKey
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_sourceId_fkey";

-- AlterTable
ALTER TABLE "LeadSource" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "name" SET DATA TYPE VARCHAR(120);

-- AlterTable
ALTER TABLE "LostReason" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "name" SET DATA TYPE VARCHAR(120);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "name" SET DATA TYPE VARCHAR(120),
ALTER COLUMN "project" DROP NOT NULL,
ALTER COLUMN "project" SET DATA TYPE VARCHAR(50),
ALTER COLUMN "basePrice" SET DEFAULT 0;

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LeadSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_lostReasonId_fkey" FOREIGN KEY ("lostReasonId") REFERENCES "LostReason"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Mavjud yozuvlar uchun tartib: seed ID tartibida (ls1, ls2 … → 0, 1 …)
UPDATE "LeadSource" t SET "sortOrder" = s.rn FROM (SELECT id, row_number() OVER (ORDER BY length(id), id) - 1 AS rn FROM "LeadSource") s WHERE t.id = s.id;
UPDATE "LostReason" t SET "sortOrder" = s.rn FROM (SELECT id, row_number() OVER (ORDER BY length(id), id) - 1 AS rn FROM "LostReason") s WHERE t.id = s.id;
UPDATE "Product" t SET "sortOrder" = s.rn FROM (SELECT id, row_number() OVER (ORDER BY length(id), id) - 1 AS rn FROM "Product") s WHERE t.id = s.id;
