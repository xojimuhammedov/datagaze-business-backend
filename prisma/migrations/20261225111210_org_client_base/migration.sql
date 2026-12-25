-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('new', 'call', 'contacted', 'meeting', 'offer', 'demo', 'signed', 'support');

-- CreateEnum
CREATE TYPE "ClientPriority" AS ENUM ('urgent', 'high', 'normal', 'low');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "clickupIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "clientStatus" "ClientStatus",
ADD COLUMN     "priority" "ClientPriority",
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "OrganizationComment" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "authorName" TEXT,
    "text" TEXT NOT NULL,

    CONSTRAINT "OrganizationComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationComment_orgId_at_idx" ON "OrganizationComment"("orgId", "at");

-- CreateIndex
CREATE INDEX "Organization_clientStatus_idx" ON "Organization"("clientStatus");

-- AddForeignKey
ALTER TABLE "OrganizationComment" ADD CONSTRAINT "OrganizationComment_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
