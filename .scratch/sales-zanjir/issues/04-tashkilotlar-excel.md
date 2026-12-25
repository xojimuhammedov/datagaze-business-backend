# Tashkilotlar: Excel eksport va import

Status: resolved
Blocked by: 03

Spec: `../spec.md` (Q10); TZ FR-04 (eksport), FR-06 (import)

## Qilinadigan ish

- Backend: `exceljs` qo'shiladi. `GET /sales/organizations/export` — joriy filtrlar bilan `.xlsx`. `GET /sales/organizations/import-template`. `POST /sales/organizations/import` (multipart): avval tekshirish natijasi (qator bo'yicha xatolar, STIR takrorlari — bazada ham, fayl ichida ham), keyin `?apply=true` bilan saqlash. Hammasi bitta tranzaksiyada.
- Frontend: "Excel" tugmasi (eksport), "Import" oynasi: shablon, fayl tanlash, tekshiruv natijasi jadvali, "Saqlash".

## Tayyor bo'lganda

- 3 qatorli faylda bittasi STIR takrori bo'lsa, oyna uni ko'rsatadi va qolgan 2 tasi saqlanadi. Eksport fayli Excel'da o'zbek harflari bilan to'g'ri ochiladi.

## Comments

**2026-12-25 — bajarildi.** Migratsiya yo'q; yangi kutubxona `exceljs` — serverda `npm ci` kerak.

- **Backend.**
  - `src/common/xlsx.ts` — umumiy yordamchi (varaq yozish, o'qish, yuklash filtri); 11-ticket ham shundan foydalanadi.
  - `src/sales/org-excel.ts` — ustunlar ro'yxati (eksport, shablon va importga bitta) va qatorlarni tekshirish, bazasiz sof modul.
  - `GET /sales/organizations/export` — ro'yxat filtrlari bilan; qo'shimcha ustunlar: bitimlar soni, tushum, qo'shilgan sana. Sales darajasi bor har kimga.
  - `GET /sales/organizations/import-template` — bo'sh varaq va "Tanlovlar" varag'i (faol lid manbalari, soha, hudud; ustunlarda tanlov ro'yxati).
  - `POST /sales/organizations/import` — standart holatda faqat tekshiradi; `?apply=true` qayta tekshirib, yaroqli qatorlarni auditi bilan bitta tranzaksiyada saqlaydi. Import va shablon — `org` ruxsati borga (Sales xodimi, Sales admin).
- **Qoidalar.**
  - Ustun sarlavha bo'yicha topiladi, ortiqcha ustunlar e'tiborsiz. Registr va apostrof turi (' ʻ ‘ ’) ahamiyatsiz.
  - Lid manbasi — faqat faol manbalardan. Soha va hudud — formadagi ro'yxatdan (`sales.constants.ts`, frontend nusxasi bilan bir xil), boshqasi xato.
  - Fayl ichidagi STIR takrorida birinchi yaroqli qator saqlanadi. STIR'siz takrorlar (faqat nomi bir xil) aniqlanmaydi.
  - Chegara: 5 MB, 2000 qator.
- **Faqat `.xlsx`** (spec Q10). TZ FR-06 dagi CSV qilinmadi, oynadan "CSV" so'zi olib tashlandi.
- **Frontend.** Soxta `ImportDialog` va "Excel" xabari o'rniga API: `components/ImportDialog.tsx`, `useImportOrganizations`, `useDownloadOrganizations`, `request.ts` da `downloadFile`.
- **Tekshirildi.** Unit 130 ta, e2e 158 ta (yangi `test/sales-org-excel.e2e-spec.ts`). Brauzerda Sales xodimi: 3 qatorli faylda bitta STIR takrori ko'rindi, 2 tasi saqlandi; CEO'da Import tugmasi yo'q.
- **Tekshirilmagan.** Fayllar haqiqiy Microsoft Excel'da ochilmadi (bu kompyuterda yo'q) — eksport macOS Quick Look'da o'zbek harflari bilan to'g'ri ko'rindi.
- `npm audit` `exceljs` orqali `unzipper` va eski `uuid` haqida ogohlantiradi. Zaif yo'llar ishlatilmaydi: stream o'quvchi chaqirilmaydi, `uuid` dan faqat v4.
- **Ochiq.**
  - Demo rejimi (`npm run dev:demo`) bu endpointlarni bilmaydi: "Excel" va "Import" u yerda ishlamaydi (avvalgi soxta oyna ishlardi).
  - Hududlar ro'yxatida Jizzax, Sirdaryo, Surxondaryo va Qoraqalpog'iston yo'q — importda bunday qator xato beradi.
