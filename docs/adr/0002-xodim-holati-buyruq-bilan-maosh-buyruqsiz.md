# Ishga qabul va ishdan bo'shatish faqat imzolangan buyruq bilan, maosh va sinov muddati buyruqsiz

Xodimning holati faqat ikki joyda **Buyruq** talab qiladi: **Ishga qabul** va **Ishdan bo'shatish**. Bu ikkala o'zgarish ham buyruq imzolanganidan keyingina kuchga kiradi:

- Ishga olingan nomzod avval **Qabul kutilmoqda** holatidagi xodim bo'ladi. Buyruq imzolangach, u `probation` holatiga o'tadi.
- Ishdan bo'shatilayotgan xodim imzodan keyin ham darhol `dismissed` bo'lmaydi. U oxirgi ish kuni o'tgandan keyin shu holatga o'tadi.

**Maosh o'zgarishi** va sinov muddatining tugashi buyruqsiz, qo'lda kiritiladi. Sinov muddati tugashida maosh ham o'zgarsa, izoh majburiy.

Bu qaror rasmiy hujjat talab qiladigan va hujjatsiz ham bo'ladigan o'zgarishlar orasidagi muvozanatdan kelib chiqqan. Ishga qabul va ishdan bo'shatish uchun Mehnat kodeksi bo'yicha imzolangan buyruq shart. Maoshni esa kompaniya hozircha alohida hujjatsiz yuritadi. Maosh uchun buyruq talab qilish ish oqimini sekinlashtirardi va foyda bermasdi.

## Considered Options

- **Hamma holat o'zgarishi buyruq orqali** (maosh ham). Rad etildi: maosh uchun buyruq hozir kerak emas, faqat ortiqcha qadam qo'shardi.
- **Holatni HR bir tugma bilan o'zgartiradi, buyruq faqat qog'oz uchun yoziladi.** Kod shunday edi: `POST /employees/:id/dismiss` xodimni darhol bo'shatardi, `dismiss` buyrug'ini imzolash esa uni ikkinchi marta bo'shatardi va cheklist yaratmasdi. Rad etildi: ikki yo'l bir-biriga zid natija berardi, imzolanmagan qaror kuchga kirib qolardi.
- **Ishga qabul buyrug'i imzolanguncha xodim yozuvi umuman yaratilmaydi.** Rad etildi: `Order.employeeId` majburiy. Buyruq ichida nomzod ma'lumotlarini alohida saqlash kerak bo'lardi.

## Consequences

- `EmployeeStatus` ga ikki yangi holat qo'shiladi ("Qabul kutilmoqda" va "Qabul bekor qilindi"). Uni xodimlar soni, actor tekshiruvi va tasdiqlovchilar ro'yxati hisobga olmasligi kerak.
- Ishga qabul buyrug'i bekor qilinsa, ariza `offer` holatiga qaytadi, xodim esa yakuniy "Qabul bekor qilindi" holatiga o'tadi. Yozuv o'chirilmaydi: buyruq unga bog'langan va tarixda qolishi kerak.
- Ishdan bo'shatish buyrug'i bekor qilinsa, offboarding cheklisti ham bekor qilinadi.
