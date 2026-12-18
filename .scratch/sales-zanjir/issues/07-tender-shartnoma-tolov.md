# Tender, shartnoma, to'lov rejasi va Finance tasdig'i

Status: resolved
Blocked by: 02, 05

Spec: `../spec.md` (Q2, Q6, Q11); TZ FR-21 … FR-26

## Qilinadigan ish

- Backend: tender ma'lumotlarini tahrirlash (`PATCH /tenders/:id`); shartnoma fayli (haqiqiy yuklash); `PATCH /payments/:id` — muddatni o'zgartirish (FR-25, faqat `planned`/`overdue`); tushum faqat `paid` (FR-26). Finance → to'lov tasdig'i, avans → "Faol mijoz" (mavjud).
- Frontend: kartochkadagi "Tender" va "Shartnoma va to'lovlar" tablari, `payments/Page.tsx` — API'ga. Finance uchun "Tasdiq kutilmoqda" ro'yxati.

## Tayyor bo'lganda

- 100 mln so'mlik shartnoma saqlanganda 30 va 70 mln lik to'lov rejasi yaratiladi (TZ qabul mezoni); Sales "keldi" deydi, Finance tasdiqlaydi, bitim "Faol mijoz"; tender orqaga qaytishi sabab bilan tarixda.

## Comments

**2026-12-18 — bajarildi** (backend va frontend `sales-zanjir` branchida).

- **Topilgan xato (FR-26).** Bitim kartochkasida tushum «keldi» deb belgilangan, lekin Finance tasdiqlamagan to'lovni ham qo'shardi (kartochka barcha to'lovlarni olib, metrikaga berardi). `revenueOf` endi faqat `paid` ni hisoblaydi; unit test va e2e bilan.
- **Backend.**
  - Migratsiya `contract_file`: `Contract.fileName`; avvalgi soxta fayl nomlari tozalanadi. `contractSchema` dan `file` olib tashlandi; fayl — `POST /sales/contracts/:id/file` (multipart, 25 MB), ko'rish `GET /api/files/contracts/:name` — Sales darajasi bor har kim. `files.controller` da har tur alohida tarmoq, noma'lumi — 404.
  - Shartnoma: tugash ≥ boshlanish; raqam takrori — 409 va qaysi tashkilotda ekani. `POST /deals/:id/contracts` faqat Shartnoma bosqichida va shartnomasiz bitimga.
  - `PATCH /tenders/:id` (platforma, lot, sanalar, summa) — audit diff bilan; tahrir va bosqich faqat bitim Tender bosqichida. Tender tarixida kim o'zgartirgani.
  - `PATCH /payments/:id` — muddat (FR-25), faqat `planned`, faqat bitim egasi/admin. «Keldi» — sana kelajakda bo'lmasin. «Keldi» va tasdiq holat sharti bilan yangilanadi (`updateMany … where status`) — parallel so'rov bitimni ikki marta «Faol mijoz»ga o'tkazmaydi.
  - To'lovlar ro'yxatida `canEdit`, shartnomaning `yearNo`, `draft`; kartochkada to'lovni kim tasdiqlagani.
- **Frontend.** Kartochkadagi "Tender" (tahrir, bosqich — orqaga qaytishda sabab, tarix, tender xarajatlari) va "Shartnoma va to'lovlar" (fayl, Muddat / Pul keldi / Tasdiqlash) tablari; `payments/Page.tsx` API'da (Finance'ga standart — "Tasdiq kutilmoqda", Sales xodimiga — o'z to'lovlari; tugayotgan shartnomalar `GET /sales/contracts` dan). Menyudagi to'lov hisoblagichi API'dan. Soxta "Excel" tugmasi olib tashlandi (11-tiket).
- **Tekshirildi.** e2e `test/sales-contracts.e2e-spec.ts`: 100 mln → 30/70; Nilufar «keldi» → tushum 0; Gulnora tasdiqlaydi → «Faol mijoz», tushum 30 mln, tarix tizimdan; ruxsatlar (boshqa rep, Finance, rep tasdig'i), muddat, shartnoma fayli, tender tahriri va orqaga qaytish. Brauzerda: Nilufar — pul keldi, muddat, shartnoma fayli, tender orqaga qaytishi; Gulnora — tasdiq, bitim «Faol mijoz», faqat ko'rish.
- **Ochiq savol.** «Keldi» qaytarib bo'lmaydi: summa xato kiritilsa Finance faqat tasdiqlay oladi. Finance'ga to'lovni «Rejada»ga qaytarish kerakmi — foydalanuvchi bilan kelishiladi.
- **Push qilinganda.** Umumiy serverda `npm run db:deploy` (migratsiyalar `sales_pilot_files` va `contract_file`).
