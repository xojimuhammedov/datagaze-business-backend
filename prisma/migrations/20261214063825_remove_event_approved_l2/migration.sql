-- approved_l2 holati hech qachon o'rnatilmagan (2-tasdiqdan keyin hodisa darhol order_pending/active bo'ladi).
-- Ehtiyot uchun: shunday qator bo'lsa, u hali 2-tasdiq kutayotgan approved_l1 ga qaytariladi.
UPDATE "Event" SET "status" = 'approved_l1' WHERE "status" = 'approved_l2';

-- AlterEnum
BEGIN;
CREATE TYPE "EventStatus_new" AS ENUM ('draft', 'submitted', 'approved_l1', 'order_pending', 'active', 'report_due', 'closed', 'rejected', 'cancelled');
ALTER TABLE "public"."Event" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Event" ALTER COLUMN "status" TYPE "EventStatus_new" USING ("status"::text::"EventStatus_new");
ALTER TYPE "EventStatus" RENAME TO "EventStatus_old";
ALTER TYPE "EventStatus_new" RENAME TO "EventStatus";
DROP TYPE "public"."EventStatus_old";
ALTER TABLE "Event" ALTER COLUMN "status" SET DEFAULT 'submitted';
COMMIT;
