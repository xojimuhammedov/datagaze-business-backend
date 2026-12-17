# Tashkilotlar va kontaktlar API'ga

Status: resolved
Blocked by: 01

Spec: `../spec.md` (Q12, Q13); TZ FR-04, FR-05, FR-07

## Qilinadigan ish

- Backend: qidiruv kontakt telefoni bo'yicha ham; filtrlar: manba, hudud, soha, bitim holati; STIR takrorlansa — 409 aniq xabar bilan (FR-05 "ogohlantirish": frontend tekshirib so'raydi); `DELETE /organizations/:id` (faqat bitimsiz, admin); `PATCH` audit maydonlar bo'yicha (Q13); tashkilot sahifasida umumiy tushum (tasdiqlangan to'lovlar).
- Frontend: `organizations/Page.tsx` va `pages/DetailPage.tsx` mock'dan API'ga (feature papkasi, har endpointga bitta hook). Tugmalar amal belgilari bo'yicha.

## Tayyor bo'lganda

- Sales xodimi tashkilot va kontakt qo'shadi, sahifa yangilansa ham saqlanadi; Finance faqat ko'radi.

## Comments

**2026-12-17 — bajarildi.**

- TZ FR-05 bo'yicha majburiy — faqat nom va lid manbasi. Migratsiya `org_optional_fields`: `inn`, `industry`, `region` ixtiyoriy (STIR bo'lsa unikal; NULL lar takrorlanadi). Bo'sh qator ('') serverda null bo'ladi. Umumiy serverda `db:deploy` kerak.
- STIR takrorlansa 409: `"Bu STIR bilan tashkilot mavjud: <nom>"` va `existing: { id, name }`. Formada 9 raqam kiritilganda ro'yxat (`q=<STIR>`) orqali oldindan ogohlantiriladi.
- Qidiruv: nom, STIR, telefon — tashkilot va kontaktlar, faqat raqamlar bo'yicha (`934105566` = `+998 93 410 55 66`). Filtrlar: `sourceId`, `region`, `industry`, `dealStatus` (open / won / lost — faqat rad etilgan / none — bitimsiz).
- Tushum serverda: faqat `paid` to'lovlar (FR-26). Kartochkada bitim bo'yicha tushum, xarajat, sof natija; oxirgi 6 faoliyat (Finance'ga — bo'sh).
- `DELETE /sales/organizations/:id` — yangi `deleteOrg` ruxsati (faqat Sales admin), bitimi bo'lsa 409. Javobda `canDelete`.
- Audit (Q13): tashkilot va kontakt PATCH — "Maydon: eski → yangi" (`src/sales/audit.ts` `diffFields`, 05-ticketda bitim uchun ham); kontakt qo'shish/o'chirish ham yoziladi.
- Frontend: `organizations/{constants,hooks,components}`, har endpointga bitta hook; ro'yxat va kartochka API'dan; tashkilot va kontaktni tahrirlash, o'chirish (amal belgilari bo'yicha).
- Test: `test/sales-organizations.e2e-spec.ts`; brauzerda Sales xodimi (yaratish, STIR ogohlantirishi, kontakt, yangilangandan keyin saqlangan, tahrirlash) va Finance (tugmalar yo'q).

**Ochiq (05-ticketgacha):** bitimlar sahifasi hali mock'da. Yangi tashkilot "Yangi bitim" oynasida ko'rinmaydi; kartochkadagi "Bitim" tugmasi vaqtincha olib tashlandi. Import va Excel tugmalari — 04-ticket. Soha va hudud ro'yxatlari hali `shared/mock/sales` dan (12-ticket).
