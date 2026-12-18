# Test pilot, xarajatlar va ichki ClickUp vazifalari

Status: resolved
Blocked by: 05

Spec: `../spec.md` (Q9); TZ FR-16 … FR-20, FR-23

## Qilinadigan ish

- Backend: pilot holati cron bilan (`planned` → `active` boshlanish kuni); xarajatga chek fayli (02-tiketdagi yordamchi); `PATCH /clickup-tasks/:id` — holatni qo'lda o'zgartirish (Q9).
- Frontend: `pilots/Page.tsx` va bitim kartochkasidagi "Test pilot" tabi API'ga: ochish, uzaytirish (sabab), yopish (natija + xulosa), xarajat (toifa, chek), vazifa qo'shish va holati.

## Tayyor bo'lganda

- Pilot ochiladi, xarajat cheki bilan qo'shiladi, muddat uzaytiriladi, "Oladi" bilan yopilgach bitim Xarid yo'liga o'ta oladi; "Olmaydi" — faqat Rad etildi.

## Comments

**2026-12-18 — bajarildi** (backend va frontend `sales-zanjir` branchida).

- **Backend.**
  - Migratsiya `sales_pilot_files`: `Expense.fileName`, `ClickupTask.description`; avvalgi soxta fayl nomlari (`/uploads/expenses/` bilan boshlanmagan) tozalanadi.
  - Pilot holati: `@Cron('10 0 * * *')` va ilova ishga tushganda `planned` → `active` (boshlanish kuni keldi); ro'yxat ham o'qishda shunday hisoblaydi.
  - Xarajat: `expenseSchema` dan `file` olib tashlandi (yo'l mijozdan qabul qilinmaydi); `pilotId`/`tenderId` shu bitimniki, toifa mavjud bo'lishi tekshiriladi. Chek — `POST /sales/expenses/:id/file` (multipart, `docUpload`, 25 MB), ko'rish `GET /api/files/expenses/:name` — Sales darajasi bor har kim (Finance ham).
  - ClickUp (spec Q9): `POST /pilots/:id/clickup` nomni serverda `[Tashkilot] [Mahsulot] sarlavha` qiladi, tavsif saqlanadi; `PATCH /clickup-tasks/:id` — holat qo'lda, audit. Skrinshot ClickUp API bilan birga qo'shiladi.
  - Qoidalar: bitimda bir vaqtda bitta yopilmagan test; Test pilot bosqichiga qaytib kelinsa yopilmagan test davom etadi; uzaytirish faqat Test pilot bosqichida; boshlanmagan testni yopib bo'lmaydi; mas'ul support — ishlayotgan xodim.
  - Bitim kartochkasi: uzaytirish tarixida kim uzaytirgani; pilotlar ro'yxatida vazifalar soni (ochiq/jami).
- **Frontend.** `pilots/Page.tsx` API'da (Sales xodimiga standart — o'z bitimlari; qator bosilsa bitim kartochkasi). Bitim kartochkasidagi "Test pilot" tabi: uzaytirish, yopish, xarajat (toifa, chek), xato vazifasi va holati; yopilgach "Xarid yo'li" yoki "Rad etildi" tugmasi. Tender tabida tender xarajatlari (FR-23). Bosqich oynasi Test pilot → Xarid yo'li ni test «Oladi» bilan yopilmaguncha oldindan bloklaydi.
- **Tekshirildi.** e2e `test/sales-pilots.e2e-spec.ts` (cron, uzaytirish, Oladi/Olmaydi, boshqa bitim testi → 400, chek yuklash va ko'rish: egasi va Finance 200, Sales'siz 403, ClickUp holati). Brauzerda Nilufar: uzaytirish, chek bilan xarajat va uni ochish, vazifa va holati, Oladi → Xarid yo'li, Olmaydi → Xarid yo'li bloklandi. Gulnora (Finance): faqat ko'rish, chek havolasi bor.
- **Push qilinganda.** Umumiy serverda `npm run db:deploy` (migratsiya `sales_pilot_files`).
