-- Rol ruxsati: 1-tasdiq "Faqat kasallik" (sick) → "HR" (hr). HR tasdiqlovchisi 1-tasdig'i HR bo'lgan barcha turlarni tasdiqlaydi.
UPDATE "Role" SET "can" = jsonb_set("can"::jsonb, '{approveL1}', '"hr"') WHERE "can"->>'approveL1' = 'sick';

-- 2-tasdiq faqat Rahbar (CEO) yoki yo'q
UPDATE "EventTypeConfig" SET "l2Approver" = 'ceo' WHERE "l2Approver" IS NOT NULL AND "l2Approver" <> 'ceo';
