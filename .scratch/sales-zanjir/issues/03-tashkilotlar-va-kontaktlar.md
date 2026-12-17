# Tashkilotlar va kontaktlar API'ga

Status: ready-for-agent
Blocked by: 01

Spec: `../spec.md` (Q12, Q13); TZ FR-04, FR-05, FR-07

## Qilinadigan ish

- Backend: qidiruv kontakt telefoni bo'yicha ham; filtrlar: manba, hudud, soha, bitim holati; STIR takrorlansa — 409 aniq xabar bilan (FR-05 "ogohlantirish": frontend tekshirib so'raydi); `DELETE /organizations/:id` (faqat bitimsiz, admin); `PATCH` audit maydonlar bo'yicha (Q13); tashkilot sahifasida umumiy tushum (tasdiqlangan to'lovlar).
- Frontend: `organizations/Page.tsx` va `pages/DetailPage.tsx` mock'dan API'ga (feature papkasi, har endpointga bitta hook). Tugmalar amal belgilari bo'yicha.

## Tayyor bo'lganda

- Sales xodimi tashkilot va kontakt qo'shadi, sahifa yangilansa ham saqlanadi; Finance faqat ko'radi.
