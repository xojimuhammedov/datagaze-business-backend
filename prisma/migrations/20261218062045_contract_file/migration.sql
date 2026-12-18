-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "fileName" TEXT;

-- Avval fayl nomi erkin matn edi (soxta "shartnoma.pdf"): yuklanmagan fayllarni tozalash
UPDATE "Contract" SET "file" = NULL WHERE "file" IS NOT NULL AND "file" NOT LIKE '/uploads/contracts/%';
