# Sales: server ruxsatlari va amal belgilari

Status: resolved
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

## Comments

**2026-12-17: bajarildi (backend).**

- Ruxsatlar jadvali — `src/sales/sales-access.ts` (sof funksiyalar, unit testlari bilan). Yozuv qaysi bitimga tegishli ekanini `SalesScopeService` topadi.
- `/api/sales/*` ning hammasi `ActorAccessPipe` orqali: Sales darajasi yo'q rol — 403. Avvalgi `requireSalesDictEditor` olib tashlandi.
- Javoblarda amal belgilari: bitim — `canEdit`, `canAddActivity`, `canComment`, `canTransfer`, `canMarkPaid`, `canConfirmPayment`; pilot, tender, shartnoma ro'yxati — `canEdit`; to'lov — `canMarkPaid`, `canConfirm`; tashkilot — `canEdit`.
- Finance bitim javobida faoliyatlarni olmaydi (`activities: []`), `GET /deals/:id/activities` va audit — 403.
- Bugungi ishlar va `reports/summary`: Sales xodimi so'ragan `ownerId` e'tiborsiz, faqat o'zi.
- `GET /sales/deals/owners` — bitim mas'uli bo'la oladiganlar. Bitim yaratish va mas'ulni almashtirishda tekshiriladi (400).
- Seed: "Bo'lim boshlig'i" roli Sales'siz; "Sotuv bo'limi boshlig'i" (`sales_head`) — o'sha HR ruxsatlari + Sales rahbari, Dilshod Rahimovga. Ta'rif `prisma/seed-data/hr.ts` da (`salesRoles`); frontenddagi `roles.ts` demo sozlamasi o'zgarmadi.
- e2e: `test/sales-access.e2e-spec.ts`. `app.e2e` dagi Dilshodning rolini "head" ga o'zgartiradigan test endi rolni saqlaydi.

**Ochiq:** so'rov tanasi noto'g'ri bo'lsa ruxsatdan oldin 400 qaytadi (Nest'da validatsiya handlerdan oldin). Ma'lumot oshkor bo'lmaydi, lekin ruxsatsiz xodim ham 400 ko'radi.
