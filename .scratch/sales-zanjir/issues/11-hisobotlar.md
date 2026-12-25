# Hisobotlar va Excel eksport

Status: resolved
Blocked by: 04, 10

Spec: `../spec.md` (Q6, Q10); TZ FR-33 … FR-36

## Qilinadigan ish

- Backend: `/sales/reports/{plus-minus,pilots,lost,sources}` — davr va kesim filtrlari; `?format=xlsx` (04-tiketdagi `exceljs` yordamchisi). Finance — moliyaviy hisobotlar (plus/minus), `rep` — faqat o'zi.
- Frontend: `reports/Page.tsx` mock'dan API'ga, "Excel" tugmasi.

## Tayyor bo'lganda

- Har bir hisobot ekranda va `.xlsx` da bir xil raqamlar bilan.

## Comments

**2026-12-25 — bajarildi.** Migratsiya yo'q.

- **Backend.** `src/sales/sales-reports.ts` — sof hisob-kitob, `ReportsService` — ma'lumot va Excel, `ReportsController` — `GET /sales/reports/{plus-minus,pilots,lost,sources}`.
  - Filtrlar: `from`, `to` (majburiy), `productId`, `ownerId`; plus/minus uchun `by` = `product` | `org` | `owner` | `month`.
  - `?format=xlsx` ekrandagi natijaning o'zini faylga yozadi, shuning uchun raqamlar farq qilmaydi.
  - Eski `GET /sales/reports/summary` olib tashlandi: uni hech narsa ishlatmasdi va Finance'ga rad sabablarini ham berardi.
- **Ta'riflar (foydalanuvchi o'zgartirishi mumkin).**
  - Plus/minus: tushum — `paid` to'lovlar, `paidAt` bo'yicha; xarajat — sanasi bo'yicha. Davrda harakati bo'lmagan guruh chiqmaydi. Mas'ul — bitimning hozirgi mas'uli.
  - Testlar: davr bilan kesishgan testlar, xarajat — testning butun xarajati.
  - Rad etilganlar: rad etilgan sana davrda; qayta ochilganlar kirmaydi.
  - Lid manbalari: davrda yaratilgan bitimlar va ularning hozirgacha natijasi. Tushumi plus/minus bilan teng bo'lishi shart emas. Konversiya = sotuv / (sotilgan + rad etilgan).
- **Ruxsatlar** (`reportScope`): Sales xodimi — faqat o'zi; Sotuv bo'limi boshlig'i, CEO va Sales admin — hammasi; Finance — faqat plus/minus, qolgani 403 (Excel ham).
- **Frontend.** `reports/{constants,hooks,interfaces,components}`, menyuda "Hisobotlar" qaytdi. Davr tanlovi `pages/sales/helpers/period.ts` ga ko'chdi (Sotuv paneli bilan umumiy).
- **Tekshirildi.** Unit 135 ta, e2e 163 ta (yangi `test/sales-reports.e2e-spec.ts` — har hisobotda API va Excel raqamlari teng). Seed'da jami tushum 255,4 mln, xarajat 51,3 mln, sof 204,1 mln — SQL yig'indisi bilan teng, tushum va test xarajati Sotuv paneliga ham mos. Brauzerda Sales xodimi, Finance va CEO.
- **Ochiq.** Demo rejimi yangi endpointlarni bilmaydi — menyudagi "Hisobotlar" u yerda "ma'lumot yo'q" ko'rsatadi. Fayllar haqiqiy Microsoft Excel'da ochilmadi.
  - To'lovlar sahifasidagi Excel (07-ticket bu yerga ishora qilgan) 11-ticket ko'lamiga kirmagan va qilinmadi.
  - Lid = bitim: bitimsiz tashkilot (masalan, Excel'dan endi import qilingan) "Lid manbalari" da ko'rinmaydi.
