# Roldagi `approveL1: 'sick'` → `'hr'`; 2-tasdiq faqat CEO

Status: ready-for-agent

Spec: `../spec.md` (Q7, Q9)

## Qilinadigan ish

- `src/admin/permissions.ts`: `approveL1` variantini o'zgartirish: `{ value: 'sick', label: 'Faqat kasallik' }` → `{ value: 'hr', label: 'HR' }`.
- Migratsiya: `Role.can` JSON'ida `approveL1 = 'sick'` bo'lgan joylarni `'hr'` ga o'zgartirish.
- Seed: seed rollarni frontend mock'idan (`@/shared/mock/roles`) oladi, shuning uchun mock'ni ham yangilash kerak.
- `src/hr/hr.schemas.ts:187` atrofi: hodisa turini yangilash sxemasida `l2Approver` faqat `'ceo'` yoki `null` bo'lishi mumkin. Migratsiya bazadagi boshqa qiymatlarni `'ceo'` ga o'zgartiradi.
- Vaqtincha `src/common/access.ts` dagi `l1 === 'sick'` ni `l1 === 'hr'` qilib qo'yish. To'liq jadval 03-tiketda keladi.
- Frontend (`datagaze-business`): rol katalogi (`shared/mock/roles.ts`) va hodisa turi formasidagi 2-tasdiq tanlovi (`EventTypesTab.tsx`). Bu alohida PR bo'ladi.

## Tayyor bo'lganda

- Bazada `'sick'` qiymati qolmaydi.
- `PATCH /hr/event-types` so'rovi `l2Approver: 'hr'` ni 400 bilan rad etadi.
- Testlar muvaffaqiyatli o'tadi.
