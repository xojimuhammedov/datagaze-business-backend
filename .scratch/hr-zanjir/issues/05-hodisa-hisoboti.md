# Hodisa hisoboti: topshirish, fayllar, qabul qilish

Status: ready-for-agent
Blocked by: 01

Spec: `../spec.md` (Q18, Q23, Q7)

## Qilinadigan ish

Backend:

- `POST /hr/reports/:id/files` va `DELETE /hr/reports/:id/files/:fileId` — hodisa fayllari bilan bir xil cheklovlar (PDF/JPG/PNG, 10 MB). Hozirgi `Report.files String[]` o'rniga hodisa fayllari kabi alohida model yoki shu massivga yo'l yozish — qaysi biri sodda bo'lsa.
- `submit`: faqat hodisa egasi yoki yaratuvchi (01 da qo'shilgan tekshiruv). `accept`/`return`: `reviewReport`.
- `GET /hr/reports` va hodisa batafsil javobidagi hisobotlarda `canSubmit`, `canReview` belgilari.

Frontend (`datagaze-business`):

- `pages/hr/reports/`: hooklar va `Page.tsx` mock `reports` o'rniga API. Sahifa nomi "Hisobotlar", matnlarda "Hodisa hisoboti".
- `EventDetailModal`: hisobot bloki — egasi/yaratuvchi uchun topshirish formasi (matn + fayllar), `reviewReport` egasi uchun qabul/qaytarish. Qaytarilgan hisobotni qayta topshirish mumkin.

## Tayyor bo'lganda

- Trening: imzo → faol → tugash sanasi o'tadi → `report_due` → xodim hisobot topshiradi → Bo'lim boshlig'i qabul qiladi → hodisa "Yakunlandi".
- Boshqa xodim hisobotni topshira olmaydi (403).
