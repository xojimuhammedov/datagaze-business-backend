-- CreateTable
CREATE TABLE "ReportFile" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT,
    "size" INTEGER NOT NULL DEFAULT 0,
    "uploadedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReportFile_reportId_idx" ON "ReportFile"("reportId");

-- AddForeignKey
ALTER TABLE "ReportFile" ADD CONSTRAINT "ReportFile_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportFile" ADD CONSTRAINT "ReportFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Eski fayl nomlari (String[]) — yangi jadvalga, fayl o'zi yo'q (url NULL), yuklovchi — hisobot egasi
INSERT INTO "ReportFile" ("id", "reportId", "name", "uploadedById")
SELECT 'rf_' || r."id" || '_' || f.ord, r."id", f.name, r."employeeId"
FROM "Report" r, unnest(r."files") WITH ORDINALITY AS f(name, ord);

-- AlterTable
ALTER TABLE "Report" DROP COLUMN "files";
