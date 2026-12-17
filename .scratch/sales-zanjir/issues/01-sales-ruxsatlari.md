# Sales: server ruxsatlari va amal belgilari

Status: ready-for-agent
Blocked by: —

Spec: `../spec.md` (Q2–Q7, "Ruxsatlar jadvali")

## Qilinadigan ish

- `src/sales/` dagi barcha endpointlar `@Actor() actor: string | null` o'rniga `ActorAccessPipe` dan foydalanadi; Sales darajasi `ActorAccess.sales` dan.
- Ruxsatlar jadvali sof funksiyalar sifatida (`src/sales/sales-access.ts`), unit testlari bilan. Frontenddagi `SALES_LEVELS` ning backend nusxasi `src/admin/permissions.ts` yonida.
- Bitim, pilot, tender, shartnoma va to'lov javoblarida amal belgilari: `canEdit`, `canMoveStage`, `canTransfer`, `canComment`, `canMarkPaid`, `canConfirm`.
- Ro'yxatlar: Finance faoliyatlarni olmaydi. Bugungi ishlar va hisobotlarda `rep` — faqat o'zi.
- Bitim mas'uli tanlovi uchun `GET /sales/owners` (Q7).
- Seed: "Bo'lim boshlig'i" rolidan `sales` olinadi, "Sotuv bo'limi boshlig'i" roli yaratiladi va Dilshod Rahimovga biriktiriladi (Q5).
- Frontend: hozircha mock ishlayveradi; faqat seed'dagi rol o'zgarishi ko'rinadi.

## Tayyor bo'lganda

- e2e: Sales xodimi boshqa xodimning bitimini o'zgartira olmaydi (403), o'zinikini o'zgartiradi; Sales rahbari mas'ulni almashtiradi, lekin bosqichni o'zgartira olmaydi; Sales xodimi to'lovni tasdiqlay olmaydi, Finance tasdiqlaydi; Sales darajasi yo'q rol — 403.
