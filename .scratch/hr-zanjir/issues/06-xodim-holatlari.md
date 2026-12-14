# Xodim holatlari: Qabul kutilmoqda, bo'shatish buyruq orqali, on_leave, sinovdan o'tish

Status: resolved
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

## Comments

**2026-12-14: bajarildi (backend + frontend `hr-zanjir`).**

- **Holat qoidalari** sof funksiyalar sifatida `src/hr/employee-status.ts` da, unit testlari bilan: `NOT_WORKING`, `NOT_HIRED`, `leaveTransition`, `hireOrderEffect`, `probationPassTarget`. Xodimlar soni, tasdiqlovchilar, bootstrap, boshliq/rahbar tanlovi va rol hisoblari `dismissed` o'rniga shu ro'yxatlardan foydalanadi.
- **Qabul kutilmoqda / bekor qilingan** xodim `x-user-id` bilan so'rov yuborsa — 403. `brief` ro'yxatiga tushmaydi, unga hodisa yaratib bo'lmaydi (400). `hire_cancelled` xodimlar ro'yxatida faqat `?status=hire_cancelled` bilan ko'rinadi.
- **Ishdan bo'shatish** endi `EventsService.startDismissal` da. U bo'shatish buyrug'i qoralamasini va `orderId` bilan bog'langan offboarding cheklistini yaratadi.
  - Ochiq buyruq bo'lsa ikkinchisi yaratilmaydi (409).
  - `POST /hr/orders` orqali `dismiss` turini qo'lda yaratib bo'lmaydi (400).
  - Imzo holatni o'zgartirmaydi: oxirgi ish kuni o'tgach cron `dismissed` qiladi. Buyruq bekor qilinsa, cheklist ham `cancelled`. Xodim allaqachon bo'shagan bo'lsa, buyruqni bekor qilib bo'lmaydi (409).
- **Ta'til cron'i** `vacation` va `sick` turlariga qaraydi; oldingi holat `statusBeforeLeave` da saqlanadi. `day_off` hisobga olinmaydi.
- **"Sinovdan o'tdi"** — `POST /employees/:id/probation-pass`. Ta'tildagi sinov xodimiga ham ishlaydi: `statusBeforeLeave` `active` ga o'zgaradi.
- **Maosh:** qo'lda o'zgartirishda sabab `probation_end` endi qabul qilinmaydi va holatga ta'sir qilmaydi. `note` ixtiyoriy.
- **Holatni qo'lda o'zgartirish** endi faqat yaratishda (`probation`/`active`). Tahrirlashda `status` maydoni yo'q: holat buyruq, "Sinovdan o'tdi" va cron orqali o'zgaradi.
- **Frontend:**
  - `EMPLOYEE_STATUSES` va `isWorking` konstantalari, holat filtri;
  - "Ishdan bo'shatish" va "Sinovdan o'tdi" dialoglari (`employees/components/StatusDialogs.tsx`);
  - ochiq bo'shatish buyrug'i haqida ogohlantirish;
  - maosh tarixida izoh;
  - tahrirlash formasida holat faqat ko'rinadi.

**Ochiq:** `pending_hire` xodimni hali hech kim yaratmaydi — bu 07-tiket (nomzod → ishga qabul). Bekor qilingan ishga qabulda arizani `offer` ga qaytarish ham 07 da (`cancelOrder` da TODO).
