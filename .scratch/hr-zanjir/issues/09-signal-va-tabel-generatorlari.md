# Signal va tabel generatorlari

Status: ready-for-agent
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
