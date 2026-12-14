# `/hr/approvals` — faqat actor bajaradigan ishlar

Status: ready-for-agent
Blocked by: 01

Spec: `../spec.md` (Q17)

## Qilinadigan ish

- `WorkforceService.approvals()` actor oladi va faqat uning ishlarini qaytaradi:
  - hodisalar — `events(..., pendingMine: true)` bilan bir xil qoida (event-workflow moduli);
  - buyruqlar — `draft` holatidagilar `editOrder` egasiga ("Tekshirish"), `draft`/`reviewed` holatidagilar `signOrder` egasiga ("Imzo");
  - vakansiya so'rovlari — `manageVacancy`;
  - tabellar — holatga mos `timesheet` qiymati (`draft` → `prepare`, `closed` → `approve`, `sent` → `accept`; `all` — hammasi).
- Hodisa bosqichi yorlig'i: `approved_l1` faqat turida `l2Approver` bo'lsa "2-tasdiq". Q13 (o'tkazib yuborish) bo'lsa hodisa bu ro'yxatga umuman tushmaydi.
- Ko'rish doirasi (01) shu yerda ham amal qiladi.
- `dashboard().pendingApprovals` — shu actor uchun son.

## Tayyor bo'lganda

- HR mas'ul bilan `GET /hr/approvals` imzolanadigan buyruqlarni qaytarmaydi; CEO bilan qaytaradi.
- 2-tasdiqsiz turdagi hodisa hech qachon "2-tasdiq" yorlig'i bilan kelmaydi.
- e2e: kamida uchta rol uchun javob tarkibi.
