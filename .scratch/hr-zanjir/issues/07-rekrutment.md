# Rekrutment: ariza o'tishlari, qo'lda baholash, "Ishga olindi", sahifalar API'ga

Status: ready-for-agent
Blocked by: 06

Spec: `../spec.md` (Q2, Q6, Q10, Q24, Q25, Q31, Q32 va "Ariza holat o'tishlari")

## Qilinadigan ish

Backend:

- `setApplicationStatus`: spec'dagi o'tish jadvali, noto'g'ri o'tish — 400, parallel o'zgarish — 409 (`claimed`).
- Qo'lda baholash (Q31): `new → scored` faqat `score` (0–100) va `summary` bilan.
- Migratsiya: `Employee.salary` nullable (hozir `BigInt NOT NULL`). Maoshsiz ishga olingan xodimga maoshni keyin `salary: 'edit'` egasi oddiy **Maosh o'zgarishi** (sabab `hire`) bilan kiritadi (Q10, Q19). Maosh ko'rsatiladigan joylar `null` ga chidamli bo'ladi.
- `POST /hr/applications/:id/hire` (`candidate: 'full'`): tanada boshlash sanasi, sinov muddati tugashi, ixtiyoriy maosh (faqat `salary: 'edit'` bilan). Bitta tranzaksiyada:
  - ariza `offer → hired`;
  - xodim `pending_hire` (bo'lim va lavozim vakansiyadan, kontaktlar nomzoddan);
  - `hire` buyrug'i qoralamasi (03 shablon), arizaga bog'langan (`Order` ga `applicationId` yoki ekvivalent);
  - onboarding cheklisti.
- `hire` buyrug'i bekor qilinsa (06), ariza `offer` holatiga qaytadi.
- `GET /hr/inbox` ga doira; `POST /hr/inbox/:id/candidate` — xabardan nomzod yaratish va xabarni qayta ishlangan deb belgilash.

Frontend (`datagaze-business`):

- `candidates/Page.tsx`, `candidates/pages/DetailPage.tsx`, `reserve/Page.tsx`, `inbox/Page.tsx`, `checklists/Page.tsx`: mock (`applications`, `cand`, `interviews`, `inboundMessages`, `checklists`) o'rniga API hooklari.
- Ariza tugmalari faqat ruxsat etilgan keyingi holatlar uchun. Qo'lda baholash formasi.
- "Ishga olindi" dialogi (Q10). Muvaffaqiyatdan keyin "Vakansiyani yopasizmi?" (Q25).
- Matnlarda "Vakansiyaga ariza" (Q6).

## Tayyor bo'lganda

- Nomzod → baholash → shortlist → suhbat → taklif → "Ishga olindi" → xodim "Qabul kutilmoqda", buyruq qoralamasi, onboarding cheklisti → CEO imzolaydi → xodim "Sinov muddatida".
- `candidates/` va `reserve/` da `@/shared/mock/hr` importi qolmaydi.
