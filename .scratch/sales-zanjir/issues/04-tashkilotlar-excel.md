# Tashkilotlar: Excel eksport va import

Status: ready-for-agent
Blocked by: 03

Spec: `../spec.md` (Q10); TZ FR-04 (eksport), FR-06 (import)

## Qilinadigan ish

- Backend: `exceljs` qo'shiladi. `GET /sales/organizations/export` — joriy filtrlar bilan `.xlsx`. `GET /sales/organizations/import-template`. `POST /sales/organizations/import` (multipart): avval tekshirish natijasi (qator bo'yicha xatolar, STIR takrorlari — bazada ham, fayl ichida ham), keyin `?apply=true` bilan saqlash. Hammasi bitta tranzaksiyada.
- Frontend: "Excel" tugmasi (eksport), "Import" oynasi: shablon, fayl tanlash, tekshiruv natijasi jadvali, "Saqlash".

## Tayyor bo'lganda

- 3 qatorli faylda bittasi STIR takrori bo'lsa, oyna uni ko'rsatadi va qolgan 2 tasi saqlanadi. Eksport fayli Excel'da o'zbek harflari bilan to'g'ri ochiladi.
