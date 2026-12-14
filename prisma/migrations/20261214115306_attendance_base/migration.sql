-- AlterTable
ALTER TABLE "Attendance" DROP COLUMN "code",
ADD COLUMN     "earlyMinutes" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "WorkTime" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "start" TEXT NOT NULL DEFAULT '09:00',
    "end" TEXT NOT NULL DEFAULT '18:00',
    "weekendDays" INTEGER[] DEFAULT ARRAY[0, 6]::INTEGER[],
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkTime_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Holiday_date_key" ON "Holiday"("date");
