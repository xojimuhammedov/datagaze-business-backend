-- AlterTable
ALTER TABLE "ClickupTask" ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "fileName" TEXT;

-- Avval fayl nomi erkin matn edi (soxta "chek.pdf"): yuklanmagan fayllarni tozalash
UPDATE "Expense" SET "file" = NULL WHERE "file" IS NOT NULL AND "file" NOT LIKE '/uploads/expenses/%';
