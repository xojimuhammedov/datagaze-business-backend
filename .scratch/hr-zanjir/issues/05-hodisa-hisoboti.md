# Hodisa hisoboti: topshirish, fayllar, qabul qilish

Status: resolved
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

## Comments

**2026-12-14: bajarildi (backend + frontend `hr-zanjir`).**

- **Fayllar.** Hisobot fayllari uchun alohida `ReportFile` modeli yaratildi, hodisa fayllari bilan bir xil cheklovlar bilan. `Report.files String[]` olib tashlandi.
  - Eski nomlar migratsiyada `url = NULL` bilan ko'chirildi: fayl nomi qoladi, lekin faylning o'zi yo'q.
  - Fayl topshirilguncha (`canSubmit`) yuklanadi va o'chiriladi. `submit` endi faqat matn oladi.
- **Kim ko'rib chiqadi.** Ko'rib chiqish (`canReview`) muallifga berilmaydi. Muallif — hisobot egasi yoki hodisani yaratgan kishi. Aks holda xodim nomidan hodisa yaratgan Bo'lim boshlig'i hisobotni o'zi topshirib, o'zi qabul qila olardi. Server ham shuni tekshiradi (403).
- **Javobdagi belgilar.** `canSubmit` va `canReview` ikki joyda keladi: `GET /hr/reports` ro'yxatida va hodisa batafsil javobidagi hisobotlarda.
- **Frontend.** `pages/hr/reports/`: hooklar va `ReportBlock`. Blok Hisobotlar sahifasida ham, hodisa oynasida ham ishlatiladi. Qaytarilgan hisobot avvalgi matn bilan qayta ochiladi.
- **Tekshirildi.** Brauzerda butun zanjir sinaldi: trening → hisobot kutilmoqda → Bo'lim boshlig'i (yaratuvchi) fayl va matn bilan topshiradi → CEO qaytaradi → qayta topshiriladi → CEO qabul qiladi → hodisa "Yakunlandi".

**Ochiq qolgan masala.** Sales xodimi kabi HR sahifalari ochilmaydigan rolda hodisa oynasi yo'q. Shuning uchun bunday xodim o'z hisobotini interfeysdan topshira olmaydi, uning nomidan faqat hodisani yaratgan kishi topshiradi. Q23 bo'yicha Telegram bot keyinroq qilinadi. Shu bosqichda xodimning o'z kabineti kerakmi, alohida hal qilish kerak.
