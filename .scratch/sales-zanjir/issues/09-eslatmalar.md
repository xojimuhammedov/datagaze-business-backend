# Eslatmalar (tizim ichida)

Status: ready-for-agent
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
