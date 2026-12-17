# Bitimlar: kanban, kartochka, faoliyatlar, rad etish

Status: resolved
Blocked by: 01

Spec: `../spec.md` (Q3, Q4, Q7, Q13); TZ FR-08 … FR-15, 3-bo'lim

## Qilinadigan ish

- Backend: bir tashkilot va mahsulotga bitta ochiq bitim (FR-11, 409); filtrlar: manba, xarid yo'li, harakatsizlar (`is_stalled`: 14 kun faoliyatsiz); `last_activity_at`; `GET /deals/:id/timeline` (faoliyatlar + bosqich tarixi + o'tkazishlar); rad etish va qayta ochish alohida (`/lose`, `/reopen`) yoki `stage` orqali — mavjud `stage` endpointi saqlanadi; `PATCH` audit (Q13); sof natija (FR-12) javobda.
- Frontend: `deals/Page.tsx` (kanban + ro'yxat), bitim kartochkasi, `StageDialog`, `ActivityDialog`, `TransferDialog`, `NewDealDialog` — mock store o'rniga API. Sudrab tashlashda server rad etsa, xabar va oyna (FR-09).
- Sales rahbari kartochkada faqat izoh qoldiradi.

## Tayyor bo'lganda

- Lid → Aloqa → Prezentatsiya → Xarid yo'li → Shartnoma brauzerda API orqali o'tadi; ruxsat etilmagan o'tish API'da ham, UI'da ham rad etiladi; rad etish va qayta ochish tarixda.

## Comments

**2026-12-17 — bajarildi.**

- FR-11: bir tashkilot va mahsulotga bitta ochiq bitim — yaratishda, qayta ochishda (lost → contact) va PATCH bilan mahsulot almashtirishda; tranzaksiya ichida `pg_advisory_xact_lock` bilan. 409 javobida `existing: { id, stage }`.
- Filtrlar (FR-10): `sourceId` (tashkilotniki), `purchaseMethod`, `stalled`; `q` — tashkilot nomi, STIR, mahsulot nomi.
- `src/sales/deal-metrics.ts`: tushum (faqat `paid`), xarajat, sof natija (FR-12), `lastActivityAt`, `isStalled` (R-05: oxirgi faoliyat yoki bosqich o'zgarishidan 14 kundan ortiq; Toshkent kuni bo'yicha). Ro'yxat va kartochkada bir xil; tashkilotlar ham shundan foydalanadi.
- `GET /sales/deals/:id/timeline` — faoliyatlar (Finance'ga yo'q), bosqich tarixi, mas'ul o'tkazishlar; bir kunda tartib id bo'yicha.
- Rad etish va qayta ochish — mavjud `/stage` endpointi orqali (qoidalar o'zgarmadi).
- PATCH audit (Q13) — `diffFields`, mahsulot nomi va so'mda summa.
- Frontend: bitim kartochkasi (`/sales/deals/:id`) qayta yaratildi — 2026-12-09 dagi arxitektura o'zgarishida tushib qolgan edi. Lenta, bosqich o'zgartirish, rad etish, qayta ochish, mas'ulni o'tkazish, izoh/faoliyat. Test pilot, tender, shartnoma tablari — faqat ko'rish (amallar 06/07). Kanban va ro'yxat API'dan; sudrashda graf qoidalari mijozda, qolgani serverda — rad etilsa xabar oynada (FR-09).
- Test: `test/sales-deals.e2e-spec.ts`; brauzerda Nilufar (yaratish, sudrash, taqiqlangan o'tish, Lid → Shartnoma, rad etish, qayta ochish, server rad etishi oynada) va Dilshod (faqat izoh, o'tkazish).

**Ochiq:**
- Test pilot bosqichidagi bitim 06-ticketgacha faqat orqaga yoki «Rad etildi»ga o'tadi (testni yopish yo'q).
- Shartnoma fayli bosqich oynasida so'ralmaydi — 07-ticketda kartochkadan yuklanadi.
- Bugungi ishlar, Pilotlar, To'lovlar, Panel, Hisobotlar hali mock'da — API bitimlari u yerda 06/07/10-ticketlargacha ko'rinmaydi.
