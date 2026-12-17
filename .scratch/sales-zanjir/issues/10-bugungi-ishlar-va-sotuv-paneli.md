# Bugungi ishlar va Sotuv paneli

Status: ready-for-agent
Blocked by: 09

Spec: `../spec.md` (Q3, Q16); TZ FR-01 … FR-03, FR-28 … FR-32

## Qilinadigan ish

- Backend: `/sales/today` TZ FR-01 bo'yicha to'liq (keyingi qadam, test tugashi, qayta aloqa, to'lov muddati, shartnoma tugashi); `/sales/dashboard/{kpi,funnel,products,risks}` — davr (oy, chorak, yil, ixtiyoriy), mahsulot, xodim filtrlari; o'tgan davr bilan solishtirish. `rep` — faqat o'zi.
- Frontend: `today/Page.tsx`, `dashboard/Page.tsx` mock'dan API'ga.

## Tayyor bo'lganda

- Seed ma'lumotida panel raqamlari qo'lda hisoblangan qiymatlarga mos (TZ qabul mezoni; test shu raqamlarni tekshiradi).
