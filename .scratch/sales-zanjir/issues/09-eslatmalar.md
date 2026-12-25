# Eslatmalar (tizim ichida)

Status: resolved
Blocked by: 05, 06, 07

Spec: `../spec.md` (Q8); TZ 6-bo'lim (R-01 … R-11), FR-38

## Qilinadigan ish

- Model: `Notification` (xodim, qoida kodi, obyekt, sana, matn, o'qilgan). Takrorlanmaslik: (qoida, obyekt, xodim, sana) unikal.
- Cron (har kuni 09:00 Toshkent; R-09, R-10 — hodisa paytida): R-01 … R-11 qoidalari sof funksiyalar sifatida, unit testlari bilan. Muddatlar (3, 7, 14 kun) sozlamada (FR-38), admin tahrirlaydi.
- Bitim yopilsa yoki sana o'zgarsa — keyingi kungi eslatma yaratilmaydi (qoidalar har safar joriy holatdan hisoblanadi, rejalashtirilgan yozuvlar saqlanmaydi).
- `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`.
- Frontend: sarlavhadagi qo'ng'iroqcha belgisi (hozir soxta qizil nuqta) — o'qilmaganlar soni va ro'yxat; bosilsa bitim kartochkasi ochiladi. Sales admin sozlamalarida "Eslatmalar" tabi API'ga.

## Tayyor bo'lganda

- Keyingi qadam sanasi bugun bo'lgan bitim mas'uliga 09:00 da bitta eslatma; cron qayta ishga tushsa ikkinchisi yaratilmaydi; tender orqaga qaytganda rahbarga darhol eslatma.

## Comments

**2026-12-25 — bajarildi.** **Migratsiya bor:** `notifications` (`Notification`, `ReminderRule`) — serverda `npm run db:deploy`.

- **Qoidalar** — `src/sales/reminders.ts`, bazasiz sof funksiyalar; saqlash, cron va API — `reminders.service.ts`.
  - Takrorlanmaslik kaliti (qoida, obyekt, xodim, sana): sana — eslatma tegishli bo'lgan muddat. Cron qayta ishlasa yangisi chiqmaydi, muddat o'zgarsa chiqadi.
  - R-03, R-06: N kun *va undan kam* qolganda, muddat yaqin kiritilsa ham eslatma keladi. R-05: har qotishga bitta.
  - R-04, R-07: har kuni bitta; yangisi chiqqanda oldingi o'qilmagani yopiladi. 3 kun kechiksa rahbarga ham.
  - R-08: keyingi yil shartnomasi faollashgan bo'lsa chiqmaydi. R-11: dushanba, o'tgan hafta raqamlari.
  - R-09, R-10: amal bilan bitta tranzaksiyada. R-10 vazifani mas'ulning o'zi yopsa ham keladi (webhook kelganda foydali bo'ladi).
- **Cron** 09:00 Toshkent; server 09:00 dan keyin ishga tushsa, bugungisini to'ldiradi. R-01, R-02, R-11 — 2 kungacha kech yuboriladi.
- **Kimga.** "Rahbar" — Sales darajasi `manager` bo'lgan hamma: CEO va Sotuv bo'limi boshlig'i. Mas'ul ishdan ketgan yoki Sales rolisiz bo'lsa, eslatma rahbarlarga boradi.
- **Sozlama (FR-38):** `GET/PUT /sales/reminder-rules` — yoqish, kunlar (1–90), qabul qiluvchi, rahbarga necha kundan keyin. O'zgartirish — faqat Sales admin, auditga yoziladi. Bazada faqat o'zgartirilgan qoidalar turadi. Paneldagi "Qotib qolgan" va yillik yangilanish 14 kunligicha.
- **API:** `GET /notifications` (`unread`, oxirgi 50 ta), `POST /notifications/:id/read`, `POST /notifications/read-all` — faqat o'ziniki. Sales darajasi yo'q xodimda bo'sh.
- **Frontend:** `pages/notifications` (qo'ng'iroqcha, har daqiqada yangilanadi), `pages/sales/reminders` (sozlamalar tabi).
- **"Bugungi ishlar"** (Q8) ga alohida yozuv qo'shilmadi: u R-01…R-08 ni joriy holatdan o'zi ko'rsatadi (10-ticket).
- **Tekshirildi.** Unit 147 ta, e2e 169 ta (yangi `test/sales-reminders.e2e-spec.ts`). Brauzerda: CEO ro'yxatdan bitimni ochdi, sanoq kamaydi; Sales admin qoidani o'zgartirdi, auditda ko'rindi; tender qaytarilganda rahbarga darhol keldi.
- **Ochiq.** Push, FCM, Telegram (Q8 — keyinroq). Demo rejimi `/notifications` ni bilmaydi. Eski eslatmalar o'chirilmaydi.
