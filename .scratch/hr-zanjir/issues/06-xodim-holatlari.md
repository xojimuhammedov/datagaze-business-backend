# Xodim holatlari: Qabul kutilmoqda, bo'shatish buyruq orqali, on_leave, sinovdan o'tish

Status: ready-for-agent
Blocked by: 03

Spec: `../spec.md` (Q2–Q4, Q9, Q11, Q12, Q19, Q20, Q33). ADR: `docs/adr/0002-xodim-holati-buyruq-bilan-maosh-buyruqsiz.md`

## Qilinadigan ish

Backend:

- `EmployeeStatus` ga yangi qiymat (masalan `pending_hire`, "Qabul kutilmoqda"). Unga ega xodim:
  - `dashboard.headcount` ga kirmaydi;
  - `loadActor` da actor bo'la olmaydi (403);
  - hodisa tasdiqlovchilari ro'yxatiga tushmaydi.
- Ishga qabul buyrug'ini (`hire`) imzolash: xodim `pending_hire` → `probation`. `hire` buyrug'ini bekor qilish: bog'liq ariza `offer` holatiga qaytadi (ariza 07-tiketda bog'lanadi). Xodim `hire_cancelled` ("Qabul bekor qilindi") holatiga o'tadi, yozuv o'chirilmaydi (Q36). Bu holat ham xodimlar soni, actor va tasdiqlovchilar ro'yxatidan chiqariladi.
- `POST /employees/:id/dismiss`: holatni o'zgartirmaydi. U `dismiss` buyrug'i qoralamasini (sana = oxirgi ish kuni, 03 dagi shablon bilan) va offboarding cheklistini yaratadi. Cheklist egalarida "Boshliq" → "Bo'lim boshlig'i".
- `dismiss` buyrug'ini imzolash xodim holatini darhol o'zgartirmaydi. Cron: imzolangan `dismiss` buyrug'ining sanasi o'tgan xodim → `dismissed`, `dismissedAt` = buyruq sanasi.
- `dismiss` buyrug'ini bekor qilish → offboarding cheklisti bekor qilinadi (`ChecklistStatus` ga `cancelled` qo'shish).
- Cron (`on_leave`): bugun `active` holatidagi ta'til yoki kasallik hodisasi bor xodim → `on_leave`, oldingi holat `Employee.statusBeforeLeave` ga saqlanadi (migratsiya). Bunday hodisa qolmagan `on_leave` xodim → `statusBeforeLeave` ga qaytadi. Holat sanalardan qayta hisoblanmaydi: sinov muddati faqat "Sinovdan o'tdi" bilan tugaydi (Q20).
- "Sinovdan o'tdi": `POST /employees/:id/probation-pass` (`addEmployee`). Tanada ixtiyoriy `salary` va `note`. `salary` faqat `salary: 'edit'` bilan qabul qilinadi va unda `note` majburiy; `SalaryHistory` ga sabab `probation_end` bilan yoziladi. Xodim `active` bo'ladi.
- Migratsiya: `SalaryHistory.note String?`. Oddiy maosh o'zgarishi (`POST /employees/:id/salary`) buyruqsiz qoladi (Q19), `note` ixtiyoriy.
- `DELETE /employees/:id` cheklovi (01 da) `pending_hire` uchun ham amal qiladi.
- Unit testlar: holat o'tishlari va cron qoidalari sof funksiya sifatida (hodisa workflow moduli uslubida).

Frontend (`datagaze-business`):

- `EMPLOYEE_STATUSES` (mock `employeeStatuses` o'rniga konstanta) ga "Qabul kutilmoqda" va "Qabul bekor qilindi". Xodimlar ro'yxatida holat filtri.
- Xodim sahifasi: "Ishdan bo'shatish" dialogi buyruq qoralamasini yaratadi va xabarida buni aytadi. "Sinovdan o'tdi" dialogi (Q33).

## Tayyor bo'lganda

- `POST dismiss` dan keyin xodim hali faol, buyruq qoralamasi va cheklist bor. Imzo va oxirgi kun o'tgach — `dismissed`.
- Faol ta'tildagi xodim ertasi cron'da `on_leave`, ta'til tugagach qaytadi.
- `pending_hire` xodimning `x-user-id` si bilan so'rov — 403.
