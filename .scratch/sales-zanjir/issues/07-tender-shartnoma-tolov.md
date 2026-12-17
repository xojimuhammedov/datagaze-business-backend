# Tender, shartnoma, to'lov rejasi va Finance tasdig'i

Status: ready-for-agent
Blocked by: 02, 05

Spec: `../spec.md` (Q2, Q6, Q11); TZ FR-21 … FR-26

## Qilinadigan ish

- Backend: tender ma'lumotlarini tahrirlash (`PATCH /tenders/:id`); shartnoma fayli (haqiqiy yuklash); `PATCH /payments/:id` — muddatni o'zgartirish (FR-25, faqat `planned`/`overdue`); tushum faqat `paid` (FR-26). Finance → to'lov tasdig'i, avans → "Faol mijoz" (mavjud).
- Frontend: kartochkadagi "Tender" va "Shartnoma va to'lovlar" tablari, `payments/Page.tsx` — API'ga. Finance uchun "Tasdiq kutilmoqda" ro'yxati.

## Tayyor bo'lganda

- 100 mln so'mlik shartnoma saqlanganda 30 va 70 mln lik to'lov rejasi yaratiladi (TZ qabul mezoni); Sales "keldi" deydi, Finance tasdiqlaydi, bitim "Faol mijoz"; tender orqaga qaytishi sabab bilan tarixda.
