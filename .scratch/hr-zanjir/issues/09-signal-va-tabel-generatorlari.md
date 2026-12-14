# Signal va tabel generatorlari

Status: resolved
Blocked by: 08

Spec: `../spec.md` (Q15, Q16, Q30)

## Qilinadigan ish

- Signal generatori (cron, kuniga bir marta; qayta ishga tushganda takror yaratmaydi):
  - `absent_no_order` — ish kuni, davomat yo'q yoki `absent`, hodisa bilan qoplanmagan;
  - `late` / `early_leave` — davomat va ish vaqtidan;
  - `report_overdue` — muddati o'tgan hodisa hisoboti;
  - `probation` — sinov muddati tugashiga 14 kun qolgan xodim.
- Qo'lda signal yaratish endpointi bo'lmaydi; `close` qoladi (`closeFlag`).
- Tabel: `POST /hr/timesheets/:month` (`timesheet: 'prepare' | 'all'`) — davomat, hodisalar, ish vaqti va bayramlardan `draft` tabel tuzadi. `draft` yoki `returned` holatida qayta chaqirilsa qatorlar qayta hisoblanadi; boshqa holatda 409.
- Generatorlar sof funksiyalar sifatida (bazasiz testlanadi), service faqat yuklaydi va saqlaydi.
- `seed.ts`: davomat demo ma'lumoti qoladi, signallar va tabel generatorlar orqali to'ldiriladi (Q30).

## Tayyor bo'lganda

- Sababsiz kelmagan xodim uchun ertasi kuni bitta signal, takror ishga tushirishda ikkinchisi yaratilmaydi.
- Yangi oy uchun tabel tuziladi va `workDays` bayram kunlarini hisobga oladi.

## Comments

**2026-12-14: bajarildi (faqat backend `hr-zanjir`; UI — 10-tiket).**

- **Qoidalar** sof funksiyalar sifatida, unit testlari bilan:
  - `src/hr/signal-rules.ts` — `attendanceSignals`, `reportSignals`, `probationSignals`;
  - `src/hr/timesheet-rules.ts` — `timesheetRow`.
- **Yuklovchi qatlam** `src/hr/generators.ts`: bazadan o'qiydi va qoidalarni chaqiradi. Nest servisi ham, seed ham shundan foydalanadi.
- **Signal generatori.** Cron har kuni 00:15 (Toshkent) da ishlaydi: oxirgi 3 kun davomatini tekshiradi, server o'chib qolgan kunlar ham qamraladi. Bugungi holat bo'yicha hisobot va sinov muddatini ham tekshiradi.
  - `absent_no_order` — ish kunida davomat yo'q yoki `absent`, kun hodisa bilan qoplanmagan. Xodim shu kuni ishga qabul qilingan va hali bo'shatilmagan bo'lishi kerak.
  - `late` va `early_leave` — 10 daqiqadan boshlab, kunlik.
  - `report_overdue` — `due` yoki `returned` holatidagi, muddati o'tgan hisobot. Signal sanasi = hisobot muddati.
  - `probation` — sinov muddati tugashiga 14 kun yoki kamroq qolgan yoki tugab bo'lgan, lekin qaror qilinmagan xodim. Signal sanasi = sinov tugash kuni.
  - Takrorlanmaslik `Signal @@unique([kind, employeeId, date])` va `skipDuplicates` bilan ta'minlanadi. Yopilgan signal ham qayta yaratilmaydi.
  - Qo'lda yaratish endpointi yo'q, faqat yopish bor (`closeFlag`).
- **Tabel.** `POST /hr/timesheets/:month`, ruxsat `timesheet: 'prepare' | 'all'`:
  - yangi oy uchun `draft` tabel yaratiladi;
  - `draft` yoki `returned` holatida qatorlar qayta hisoblanadi, holat o'zgarmaydi;
  - boshqa holatlarda 409, kelajak oyi uchun 400.
- **Tabel qatori qanday hisoblanadi:**
  - `workDays` — xodim ishlagan oraliqdagi, bayram va dam olish kunlarisiz ish kunlari;
  - har bir o'tgan ish kuni quyidagi tartibda bitta ustunga tushadi: hodisa bo'lsa tegishli ustun, davomat bo'lsa `worked`, aks holda `absent`;
  - `diff` da sababsiz kelmagan kunlar, kechikish va erta ketishlar soni va jami vaqti, "Oy tugamagan" izohi bo'ladi.
- **Seed (Q30):**
  - noyabr davomatining `lateMinutes` va `earlyMinutes` qiymatlari ish vaqtidan qayta hisoblanadi;
  - signallar va noyabr tabeli generatorlar orqali yaratiladi;
  - sentyabr va oktyabr tabellari qatorsiz, holati mock'dan olinadi.

**Ochiq:**
- Kechikish va erta ketish chegarasi (10 daqiqa) hozircha kod konstantasi, sozlamada emas.
- `Attendance.flag` ustuni ishlatilmay qoldi: signallar alohida jadvalda. Uni 11-tiketda olib tashlash mumkin.
