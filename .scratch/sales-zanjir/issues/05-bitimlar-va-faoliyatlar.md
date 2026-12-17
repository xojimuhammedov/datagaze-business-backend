# Bitimlar: kanban, kartochka, faoliyatlar, rad etish

Status: ready-for-agent
Blocked by: 01

Spec: `../spec.md` (Q3, Q4, Q7, Q13); TZ FR-08 … FR-15, 3-bo'lim

## Qilinadigan ish

- Backend: bir tashkilot va mahsulotga bitta ochiq bitim (FR-11, 409); filtrlar: manba, xarid yo'li, harakatsizlar (`is_stalled`: 14 kun faoliyatsiz); `last_activity_at`; `GET /deals/:id/timeline` (faoliyatlar + bosqich tarixi + o'tkazishlar); rad etish va qayta ochish alohida (`/lose`, `/reopen`) yoki `stage` orqali — mavjud `stage` endpointi saqlanadi; `PATCH` audit (Q13); sof natija (FR-12) javobda.
- Frontend: `deals/Page.tsx` (kanban + ro'yxat), bitim kartochkasi, `StageDialog`, `ActivityDialog`, `TransferDialog`, `NewDealDialog` — mock store o'rniga API. Sudrab tashlashda server rad etsa, xabar va oyna (FR-09).
- Sales rahbari kartochkada faqat izoh qoldiradi.

## Tayyor bo'lganda

- Lid → Aloqa → Prezentatsiya → Xarid yo'li → Shartnoma brauzerda API orqali o'tadi; ruxsat etilmagan o'tish API'da ham, UI'da ham rad etiladi; rad etish va qayta ochish tarixda.
