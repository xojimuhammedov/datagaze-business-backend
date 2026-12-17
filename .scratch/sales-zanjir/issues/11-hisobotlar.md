# Hisobotlar va Excel eksport

Status: ready-for-agent
Blocked by: 04, 10

Spec: `../spec.md` (Q6, Q10); TZ FR-33 … FR-36

## Qilinadigan ish

- Backend: `/sales/reports/{plus-minus,pilots,lost,sources}` — davr va kesim filtrlari; `?format=xlsx` (04-tiketdagi `exceljs` yordamchisi). Finance — moliyaviy hisobotlar (plus/minus), `rep` — faqat o'zi.
- Frontend: `reports/Page.tsx` mock'dan API'ga, "Excel" tugmasi.

## Tayyor bo'lganda

- Har bir hisobot ekranda va `.xlsx` da bir xil raqamlar bilan.
