# `/hr/approvals` — faqat actor bajaradigan ishlar

Status: resolved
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

## Comments

**2026-12-14: bajarildi (faqat backend; frontend 04-tiketda ulanadi).**

- Hodisalar `EventsService.events({ pendingMine: true }, a)` orqali olinadi, shuning uchun tasdiqlovchi qoidasi bitta joyda turadi.
- Buyruq yorlig'i: `signOrder` egasiga — "Imzo"; faqat `editOrder` egasiga — "Tekshiruv". CEO qoralamani ham imzolay oladi, shuning uchun qoralama unda "Imzo" bo'lib ko'rinadi.
- Turdan 2-tasdiq olib tashlanganda `approved_l1` da turgan hodisa "Yakuniy tasdiq" yorlig'ini oladi: uni hali ham Rahbar yakunlaydi (ADR-0001).
- Tabel `returned` holatida HR'ga "Qayta tayyorlash" sifatida tushadi (avval ro'yxatda yo'q edi).
- Vakansiya so'rovlari `manageVacancy` egasiga, bo'lim doirasi bilan.
- `test/approvals.e2e-spec.ts`: HR mas'ul, CEO, Bo'lim boshlig'i, Finance va Sales; boshqaruv panelidagi son.
