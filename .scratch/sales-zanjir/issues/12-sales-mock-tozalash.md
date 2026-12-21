# Sales ko'prigini olib tashlash (mock bitta faylda qoladi), spravochniklar

Status: resolved
Blocked by: 03, 04, 05, 06, 07, 08, 09, 10, 11

Spec: `../spec.md` (Q1); TZ FR-37, FR-39

## Qilinadigan ish

- Frontend: ko'prik kodi — `useSalesStore.ts` va `pages/sales/helpers/salesStaff.ts` — o'chiriladi.
- **Mock ma'lumot o'chirilmaydi** (foydalanuvchi qarori, 2026-12-21): Sales mock'i bitta alohida faylda qoladi — `shared/mock/sales.ts`. Unda faqat ma'lumot qoladi: tashkilotlar, kontaktlar, bitimlar, pilotlar, xarajatlar, ClickUp vazifalari, tenderlar, shartnomalar, to'lovlar, faoliyatlar, fayllar, bitim tarixi, spravochniklar. Seed (`prisma/seed.ts`) va demo rejimi (`scripts/record-demo.mjs` → `fixtures.json`) shu fayldan foydalanishda davom etadi; seed xodimlarni o'zi `H.employees` orqali bog'laydi, `salesStaff.ts` unga kerak emas.
- Ilova konstantalari (`STAGES`, `LOST`, `NEXT`, `OPEN_STAGES`, `stageMeta`, `stageIndex`, `purchaseMethods`, `activityTypes`, `pilotStatuses`, `pilotOutcomes`, `paymentTypes`, `paymentStatuses`, `clickupStatuses`) mock emas — `pages/sales/constants/` ga ko'chadi, sahifalar shu yerdan oladi. Mock yordamchilari (`org`, `pilotOf`, `pilotState`, `TODAY` …) sahifalarda ishlatilmaydi. `AGENTS.md` yangilanadi.
- Sales admin: tender bosqichlari (tartib bilan) va xarajat toifalari to'liq CRUD (FR-37), "Foydalanuvchilar" tabi API'dan. ClickUp sozlamalari tabi "keyinroq" deb qoladi (Q9).

## Tayyor bo'lganda

- `grep -rn "useSalesStore\|salesStaff" src` — hech narsa; `grep -rln "shared/mock/sales" src` — faqat `shared/mock/` ichidagi fayllar (hech bir sahifa yoki komponent import qilmaydi).
- `shared/mock/sales.ts` joyida, ma'lumotlari to'liq; `npm run build`, seed va `npm run dev:demo` ishlaydi.

## Comments

**2026-12-21 — bajarildi.** 04, 09 va 11-tiketlar qilinmagan. Foydalanuvchi ularsiz tizimdan foydalanish mumkin deb hisobladi va 12-ni oldinroq qilishni so'radi.

- **Mock** (`shared/mock/sales.ts`) o'chirilmadi. Unda faqat ma'lumot va mock yozuv tiplari qoldi: `DealInterface`, `PaymentInterface` … interfeys fayllaridan shu faylga ko'chdi.
  - Fayl bog'liqliksiz, uni hech bir sahifa import qilmaydi.
  - Mock yordamchilari (`org`, `pilotOf`, `pilotState` …) va `SALES_REPS` olib tashlandi; seed ularni ishlatmaydi.
- **Konstantalar** — `pages/sales/constants/sales.constants.ts`: bosqichlar, o'tishlar, holat va tur nomlari, soha va hudud ro'yxatlari.
- **O'chirilgan ko'prik kodi:** `useSalesStore.ts`, `salesStaff.ts`, `useDealMetrics.ts`, `DealLink.tsx` va `deal.helpers` dagi mock yordamchilari.
  - `useSalesAccess()` dan mock ID'li `userId`, `ownerId`, `canEditDeal` olib tashlandi; yozuv ruxsatlari faqat server amal belgilarida.
  - `daysFrom` va `DueText` endi haqiqiy bugungi sanadan hisoblaydi (avval mock `TODAY` edi).
- **Hisobotlar** sahifasi mock'da edi (11-tiket). Foydalanuvchi qarori bilan vaqtincha yopildi: menyuda yo'q, sahifa "keyingi bosqichda" xabarini ko'rsatadi.
- **FR-37.**
  - Migratsiya `sales_dict_active`: `ExpenseCategory.isActive` va `sortOrder`, `TenderStage.isActive`.
  - Xarajat toifalari umumiy spravochnik servisida: `/sales/dictionaries/expense-categories`, GET/POST/PATCH/DELETE. Tahrirlash Sales admin va Finance'da; ishlatilgan toifani o'chirishda 409.
  - Tender bosqichlari: `/sales/dictionaries/tender-stages` (`TenderStagesService`), faqat Sales admin.
    - Yaratilgan bosqich oxiriga qo'shiladi; `POST :id/move` qo'shni bilan o'rin almashtiradi; nom takrorlansa 409.
    - Faolsizlantirish mumkin; ishlatilgan bosqichni o'chirishda 409.
  - Eski umumiy `:kind` yo'llari olib tashlandi.
  - Tanlovlarda (xarajat, bosqich oynasi, tender bosqichi) faqat faol yozuvlar ko'rinadi.
- **Sales admin sahifasi:**
  - Spravochniklar API'dan.
  - "Foydalanuvchilar" rollar va xodimlar API'sidan.
  - "Audit jurnali" `GET /sales/audit` dan.
  - "Eslatmalar" faqat ko'rish uchun (09-tiket), "ClickUp" — "keyinroq" (Q9). Soxta formalar olib tashlandi.
- **"/" xatosi ham tuzatildi:** sahifa ruxsati layout'dan marshrutga ko'chdi (`PageGuard`, `SalesGuard`).
  - "/", `/hr`, `/sales` va noma'lum yo'llar avval rolning bosh sahifasiga yo'naltiriladi.
  - Sales xodimi login qilgach `/sales/today` ni ko'radi; ruxsatsiz sahifa hamon "Ruxsat yo'q".
- **Tekshirildi:**
  - `grep useSalesStore|salesStaff src` — hech narsa; `shared/mock/sales` ni hech bir sahifa import qilmaydi.
  - `npm run build`.
  - Seed worktree'dagi mock bilan vaqtinchalik bazada: 26 bitim.
  - e2e 21 fayl, shu jumladan yangi `test/sales-dict-admin.e2e-spec.ts`.
  - Brauzerda: "/", `/hr`, `/sales`, noma'lum yo'l, `/hr/roles` (Sales xodimi); admin — tender bosqichi qo'shish, surish, o'chirish, audit; Finance — faqat xarajat toifalari; Hisobotlar xabari.
- **Push qilinganda:** umumiy serverda `npm run db:deploy` (migratsiya `sales_dict_active`).
- **Bajarilmagan mezon — `npm run dev:demo`.** Demo fixture'larida yangi endpointlar yo'q: `/sales/today`, `/sales/dashboard/*`, `/sales/dictionaries/{tender-stages,expense-categories}`, `/sales/audit`. Bugungi ishlar, Panel va admin kartalari demo'da "ma'lumot yo'q" ko'rsatadi, toki `scripts/record-demo.mjs` bilan qayta yozilmaguncha.
  - Fixture'larda `isActive` maydoni ham yo'q. Shuning uchun tanlovlar `isActive !== false` bilan filtrlaydi (frontend 2055e13).
  - Qayta yozish foydalanuvchi bilan kelishiladi.
