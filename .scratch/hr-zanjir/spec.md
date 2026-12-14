# HR zanjiri: uzilgan bo'g'inlarni ulash va ruxsatlarni serverga ko'chirish

Status: ready-for-agent

## Muammo

Hodisa workflow'i (`../event-workflow/`) serverda to'liq ishlaydi, lekin zanjirning keyingi bo'g'inlari frontendda hali mock'da:

- `orderRequired` turlari (ta'til, safar, trening) `order_pending` da qolib ketadi. Buyruqlar sahifasi mock, "Imzolash" tugmasi esa faqat toast chiqaradi.
- `reportDays` bo'lgan hodisalar hech qachon `closed` bo'lmaydi, chunki Hisobotlar sahifasi ham mock.
- Davomat, tabel, signallar, cheklistlar va Boshqaruv paneli mock'dan o'qiydi. Davomat, signal va tabel qatorlari bazaga faqat `seed.ts` orqali tushadi.
- Bugungi ishlar sahifasidagi buyruqlar va tabellar `approvalsFor` (mock) orqali hisoblanadi. `/hr/approvals` esa actorni hisobga olmaydi va turida 2-tasdiq bo'lmagan hodisani ham "2-tasdiq" deb ko'rsatadi.

Server tomonda ruxsat tekshiruvi faqat hodisalar, vakansiyalar va spravochniklarda bor:

- `GET /hr/employees` `x-user-id` siz ham `salary` ni qaytaradi.
- `signOrder` `can.signOrder` ni tekshirmaydi.
- Buyruq, hodisa hisoboti, tabel, signal, ariza, suhbat, cheklist, xodim CRUD, maosh va ishdan bo'shatish endpointlari actorsiz ishlaydi.

Xodim hayotiy sikli ham uzilgan:

- "Ishga olindi" holati xodim, buyruq yoki cheklist yaratmaydi.
- Ishdan bo'shatishning ikki yo'li bor va ular bir-biriga zid. `POST dismiss` buyruqsiz bo'shatib cheklist yaratadi. `dismiss` buyrug'ini imzolash esa cheklistsiz bo'shatadi.
- `on_leave` holati hech qachon avtomatik qo'yilmaydi.
- AI baholash (`rescore`) faqat jurnalga yozadi, shuning uchun arizalar `new` holatidan chiqmaydi.

## Qarorlar (grilling, 2026-12-14)

Atamalar: `GLOSSARY.md`. Xodim holati va buyruq: `docs/adr/0002-xodim-holati-buyruq-bilan-maosh-buyruqsiz.md`.

| # | Qaror |
|---|---|
| Q1 | Avval server ruxsatlari, keyin buyruq va hisobot ekranlari. Aks holda yangi ulangan "Imzolash" himoyasiz qoladi. |
| Q2 | Ariza `hired` bo'lganda xodim (**Qabul kutilmoqda**), ishga qabul buyrug'i (qoralama) va onboarding cheklisti yaratiladi. Xodim buyruq imzolangach kuchga kiradi. |
| Q3 | **Ishdan bo'shatish** faqat buyruq orqali amalga oshadi. Bo'shatish boshlanganda buyruq qoralamasi va offboarding cheklisti yaratiladi. |
| Q4 | Ta'til yoki kasallik `active` bo'lgan kunlarda xodim holati `on_leave` bo'ladi, hodisa tugagach oldingi holatiga qaytadi. Buni cron bajaradi, qo'lda qo'yilmaydi. Otgul, safar va trening holatni o'zgartirmaydi. |
| Q5 | **Davomat** qo'lda kiritiladi, hodisa bilan qoplangan kunlar esa hodisadan to'ldiriladi. **Tabel** davomatdan tuziladi. Turniket yoki qurilmadan import — keyinroq. |
| Q6 | Application = **Vakansiyaga ariza**. Yolg'iz "Ariza" so'zi rekrutment ma'nosida ishlatilmaydi. |
| Q7 | Server ruxsatlari pastdagi "Ruxsatlar jadvali" bo'yicha. Frontend tugmalari ham shu kalitlar bo'yicha ko'rsatiladi. |
| Q8 | Xodimlar, buyruqlar, hodisa hisobotlari, davomat, tabel, signallar va cheklistlar ro'yxatlari serverda rol doirasi bo'yicha filtrlanadi (`scope: 'dept'` — faqat o'z bo'limi). Frontenddagi `inScope` o'chiriladi. |
| Q9 | Yangi xodim holati **Qabul kutilmoqda**. Bunday xodim xodimlar soniga kirmaydi, actor yoki tasdiqlovchi bo'la olmaydi. Buyruq imzolanganda `probation` holatiga o'tadi. Buyruq bekor qilinsa, ariza `offer` holatiga qaytadi, xodim esa **Qabul bekor qilindi** holatiga o'tadi (Q36). |
| Q10 | "Ishga olindi" dialogi faqat `candidate: 'full'` ruxsatida ochiladi. U boshlash sanasi, sinov muddati (standart 3 oy) va maoshni so'raydi; maosh maydoni faqat `salary: 'edit'` bo'lsa ko'rinadi. Bo'lim va lavozim vakansiyadan olinadi. Maosh kiritilmasa, uni keyin `salary: 'edit'` egasi oddiy **Maosh o'zgarishi** (sabab `hire`) bilan kiritadi — Q19 ga muvofiq. |
| Q11 | Ishdan bo'shatish buyrug'i imzolangach, xodim oxirgi ish kuni (`Order.date`) o'tgandan keyin `dismissed` bo'ladi (cron). Buyruq bekor qilinsa, offboarding cheklisti ham bekor qilinadi. |
| Q12 | `DELETE /employees/:id` faqat hodisasi, buyrug'i va davomati yo'q xodim uchun ishlaydi (xato kiritilgan yozuv). Qolganlari faqat bo'shatish orqali. |
| Q13 | **Ish vaqti**: kompaniya bo'yicha yagona, 09:00–18:00, shanba va yakshanba dam olish kuni. Admin sozlamalarida tahrirlanadi. Kechikish va erta ketish shundan o'lchanadi. |
| Q14 | **Bayram kuni** ro'yxatini Admin yuritadi. Tabeldagi `workDays` shundan hisoblanadi. |
| Q15 | **Signal**lar cron orqali davomat va hodisalardan yaratiladi: sababsiz kelmaslik, kechikish, erta ketish, hisobot muddati o'tgani, sinov muddati tugayotgani. Qo'lda yaratilmaydi, faqat yopiladi. |
| Q16 | HR "Oy tabelini tuzish" tugmasini bosadi: tabel davomat va hodisalardan `draft` holatida yaratiladi. `draft` yoki `returned` holatida qayta hisoblash mumkin. |
| Q17 | `/hr/approvals` faqat shu actor bajarishi kerak bo'lgan ishlarni qaytaradi. Bosqich yorlig'i hodisa turiga qarab beriladi. Bugungi ishlar sahifasi va menyudagi son faqat shu endpointdan olinadi. |
| Q18 | Atamalar: **Hodisa hisoboti** (sahifa nomi "Hisobotlar" bo'lib qoladi). "Rahbar paneli" → **Boshqaruv paneli**. Cheklistdagi "Boshliq" → **Bo'lim boshlig'i**. |
| Q19 | **Maosh o'zgarishi** buyruqsiz, qo'lda kiritiladi (`salary: 'edit'`). |
| Q20 | "Sinovdan o'tdi" amali xodimni `active` holatiga o'tkazadi. Agar maosh ham o'zgarsa, izoh majburiy. |
| Q21 | `Order` ga `text` maydoni qo'shiladi. Buyruq yaratilganda server matnni tur bo'yicha shablondan tuzadi. Imzolanguncha `editOrder` bilan tahrirlanadi, imzodan keyin qulflanadi. AI-09 qoralamasi keyinroq. |
| Q22 | Buyruq PDF'i bu rejaga kirmaydi. |
| Q23 | Hodisa egasi yoki yaratuvchi hodisa oynasidan **Hodisa hisoboti**ni topshiradi (matn va fayllar). Fayllar hodisa fayllari kabi yuklanadi. Telegram bot keyinroq. |
| Q24 | Ariza holat o'tishlari serverda tekshiriladi (pastdagi jadval). |
| Q25 | "Ishga olindi" vakansiyani avtomatik yopmaydi. Frontend "Vakansiyani yopasizmi?" deb so'raydi. |
| Q26 | Davomatni kiritish: `timesheet: 'prepare' \| 'all'` (yangi kalit qo'shilmaydi). Ish vaqti va bayram kunlari: `admin: 'all'`. |
| Q27 | Tasdiqlovchi ta'tilda bo'lsa, avtomatik vakolat berish yo'q. **Zaxira tasdiqlovchi** tasdiqlaydi, ta'tildagi xodimning o'zi ham tasdiqlay oladi. Delegatsiya — keyingi bosqich. |
| Q28 | Haqiqiy login (parol + token) production'dan oldin majburiy. Shu paytgacha tizim faqat ichki test uchun: `x-user-id` sarlavhasini almashtirib ruxsatlarni chetlab o'tish mumkin. |
| Q29 | Reja shu papkada: spec + raqamlangan tiketlar. |
| Q30 | Davomat, signal va tabel generatorlari tayyor bo'lguncha seed ma'lumotlari demo uchun qoladi. Keyin seed ham shu generatorlar orqali to'ldiriladi. |
| Q31 | AI tayyor bo'lguncha arizani `candidate: 'full'` qo'lda baholaydi: ball (0–100) va izoh kiritiladi, ariza `scored` bo'ladi. AI keyin shu maydonlarni to'ldiradi. |
| Q32 | Kiruvchi xabarlar sahifasi `GET /hr/inbox` ga ulanadi va unda "Nomzod yaratish" amali bo'ladi. Telegram va email integratsiyasi bu rejaga kirmaydi. |
| Q33 | "Sinovdan o'tdi" dialogi `addEmployee` ruxsati bilan ochiladi. Yangi maosh ixtiyoriy va faqat `salary: 'edit'` bo'lsa ko'rinadi; kiritilsa izoh majburiy (`SalaryHistory.note`, sabab `probation_end`). |
| Q34 | ADR-0002 yozildi. |
| Q35 | Ish ketma-ketligi — pastdagi "Tiketlar" bo'limi. |
| Q36 | Ishga qabul buyrug'i bekor qilinsa, xodim yozuvi o'chirilmaydi: u yakuniy **Qabul bekor qilindi** holatiga o'tadi. Yozuv va bekor qilingan buyruq tarixda qoladi, xodim hech qayerda (xodimlar soni, actor, tasdiqlovchi, doira ro'yxatlari standart filtri) hisobga olinmaydi. O'chirish (Q12) bilan ham, `Order.employee` (Restrict) bilan ham to'qnashmaydi. |

## Ruxsatlar jadvali (Q7, Q26)

| Amal | Ruxsat |
|---|---|
| Xodimni yaratish, tahrirlash, rasmini almashtirish, bo'shatishni boshlash, "Sinovdan o'tdi" | `addEmployee` |
| Maoshni o'zgartirish | `salary: 'edit'` |
| Javobdagi `salary` maydoni (xodim, maosh tarixi) | `salary` ruxsati yo'q bo'lsa olib tashlanadi |
| Bo'lim va lavozimlar CRUD, ish vaqti, bayram kunlari | `admin: 'all'` |
| Buyruqni tekshirish, matnini tahrirlash, qoralamani bekor qilish | `editOrder` |
| Buyruqni imzolash, imzolangan buyruqni bekor qilish | `signOrder` |
| Hodisa hisobotini topshirish | hodisa egasi yoki yaratuvchi |
| Hodisa hisobotini qabul qilish yoki qaytarish | `reviewReport` |
| Tabel: `draft→closed`, `returned→closed`, `returned→draft`, qayta hisoblash, tabel tuzish | `timesheet: 'prepare' \| 'all'` |
| Tabel: `closed→sent` (yoki `closed→draft`) | `timesheet: 'approve' \| 'all'` |
| Tabel: `sent→confirmed` yoki `sent→returned` | `timesheet: 'accept' \| 'all'` |
| Davomatni kiritish | `timesheet: 'prepare' \| 'all'` |
| Signalni yopish | `closeFlag` |
| Ariza holati, qo'lda baholash, suhbat | `candidate: 'full'` (`'propose'` faqat taklif yuboradi) |
| Nomzod yaratish (qo'lda yoki kiruvchi xabardan) | `candidate: 'full'` |
| Cheklist bandini belgilash | `addEmployee` yoki `admin: 'all'` |

Ro'yxatlar Q8 bo'yicha rol doirasi bilan filtrlanadi. Ruxsatsiz amal — 403 `FORBIDDEN`.

## Ariza holat o'tishlari (Q24, Q31)

| Qayerdan | Qayerga |
|---|---|
| `new` | `scored` (AI yoki qo'lda baholash) |
| `scored` | `shortlisted` |
| `shortlisted` | `interview` (suhbat yaratilganda) |
| `interview` | `offer` |
| `offer` | `hired` ("Ishga olindi" dialogi) |
| `new`, `scored`, `shortlisted`, `interview`, `offer` | `reserve` (rad sababi majburiy) |
| `reserve` | `shortlisted` (qayta tiklash) |
| `hired` | — (yakuniy; faqat ishga qabul buyrug'i bekor qilinsa `offer` ga qaytadi, Q9) |

## Tiketlar

Har bir bosqich oxirida ishlaydigan natija bor. 1–5-tiketlar hodisa zanjirini oxirigacha ulaydi.

1. `issues/01-server-ruxsatlari.md`
2. `issues/02-approvals-actor-boyicha.md` (blocked by 01)
3. `issues/03-buyruq-matni-va-ruxsatlari.md` (blocked by 01)
4. `issues/04-frontend-buyruqlar-va-bugungi-ishlar.md` (blocked by 02, 03)
5. `issues/05-hodisa-hisoboti.md` (blocked by 01)
6. `issues/06-xodim-holatlari.md` (blocked by 03)
7. `issues/07-rekrutment.md` (blocked by 06)
8. `issues/08-davomat-asosi.md` (blocked by 01)
9. `issues/09-signal-va-tabel-generatorlari.md` (blocked by 08)
10. `issues/10-frontend-davomat-tabel-panel.md` (blocked by 09)
11. `issues/11-mock-tozalash.md` (blocked by 04, 05, 07, 10)
12. `issues/12-autentifikatsiya.md` (blocked by 11)
