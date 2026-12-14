# Rekrutment: ariza o'tishlari, qo'lda baholash, "Ishga olindi", sahifalar API'ga

Status: resolved
Blocked by: 06

Spec: `../spec.md` (Q2, Q6, Q10, Q24, Q25, Q31, Q32 va "Ariza holat o'tishlari")

## Qilinadigan ish

Backend:

- `setApplicationStatus`: spec'dagi o'tish jadvali, noto'g'ri o'tish — 400, parallel o'zgarish — 409 (`claimed`).
- Qo'lda baholash (Q31): `new → scored` faqat `score` (0–100) va `summary` bilan.
- `Employee.salary` 01-tiketda nullable qilingan. Maoshsiz ishga olingan xodimga maoshni keyin `salary: 'edit'` egasi oddiy **Maosh o'zgarishi** (sabab `hire`) bilan kiritadi (Q10, Q19). Maosh ko'rsatiladigan joylar `null` ga chidamli bo'ladi.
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

## Comments

**2026-12-14: bajarildi (backend + frontend `hr-zanjir`).**

- **Ariza o'tishlari** sof funksiyalar sifatida `src/hr/application-workflow.ts` da, unit testlari bilan. Har bir arizaga `next`, `canInterview`, `canHire` qaytadi; frontend tugmalarni va Kanban'dagi ruxsat etilgan ko'chirishlarni shulardan oladi. Ro'yxatda yo'q o'tish 400 qaytaradi.
- **Qo'lda baholash:** `scored` ga o'tishda ball va izoh majburiy. Rezervga o'tishda faol rad sababi majburiy.
- **Suhbat** faqat `shortlisted` yoki `interview` holatida belgilanadi; `shortlisted` → `interview`.
- **"Ishga olindi"** — `POST /applications/:id/hire`, bitta tranzaksiyada:
  - ariza `offer` → `hired`;
  - xodim `pending_hire` holatida yaratiladi; ilgari bekor qilingan qabul bo'lsa, o'sha xodim yozuvi qayta ishlatiladi;
  - maosh berilsa, maosh tarixiga `hire` yozuvi (faqat maoshni tahrirlash huquqi bilan, aks holda 403);
  - ishga qabul buyrug'i qoralamasi (`Order.applicationId` bilan);
  - 6 bandli onboarding cheklisti.
  Buyruq imzolangach xodim "Sinov muddatida" bo'ladi.
- **Qabul buyrug'ini bekor qilish:** ariza `offer` ga qaytadi, xodim `hire_cancelled`, bog'langan cheklist `cancelled`. Imzolangan qabul buyrug'ini bekor qilib bo'lmaydi (409).
- **Nomzodlar:** bo'lim boshlig'i faqat o'z bo'limi vakansiyalaridagi nomzodlarni ko'radi. Kutilgan maosh maosh huquqisiz yashiriladi.
- **Kiruvchi xabarlar:** `GET /inbox`, `POST /inbox/:id/candidate` (ixtiyoriy vakansiyaga ariza bilan) va `POST /inbox/:id/ignore`. Yangi holatlar `processed` va `ignored`. Hammasi `candidate: 'full'` huquqini talab qiladi.
- **Cheklistlar:** bekor qilinganlari standart ro'yxatda ko'rinmaydi; ularning bandini belgilash 409. Ro'yxatda bo'lim nomi va buyruq raqami bor.
- **Frontend:**
  - nomzodlar ro'yxati va kartasi, rezerv, kiruvchi xabarlar va cheklistlar sahifalari API'ga ulandi;
  - Q25 — "Ishga olindi"dan keyin vakansiyani yopish taklifi.

**Ochiq:**
- Seed'da `hr` rolida `candidate: null`, shuning uchun nomzodlar bilan faqat CEO ishlay oladi. Kiruvchi xabarlar sahifasi `hr` va `admin` rollarida bor, CEO'da yo'q.
- `POST /employees` hali ham buyruqsiz to'g'ridan-to'g'ri `probation` xodim yaratadi.
