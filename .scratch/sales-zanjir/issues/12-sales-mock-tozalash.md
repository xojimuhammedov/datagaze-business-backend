# Sales mock'i va ko'prigini olib tashlash, spravochniklar

Status: ready-for-agent
Blocked by: 03, 04, 05, 06, 07, 08, 09, 10, 11

Spec: `../spec.md` (Q1); TZ FR-37, FR-39

## Qilinadigan ish

- Frontend: `useSalesStore.ts`, `shared/mock/sales.ts`, `pages/sales/helpers/salesStaff.ts` o'chiriladi. Seed uchun kerakli Sales ma'lumoti backend `prisma/seed-data/sales.ts` ga ko'chadi (HR 11-tiketdagidek), `AGENTS.md` yangilanadi.
- Sales admin: tender bosqichlari (tartib bilan) va xarajat toifalari to'liq CRUD (FR-37), "Foydalanuvchilar" tabi API'dan. ClickUp sozlamalari tabi "keyinroq" deb qoladi (Q9).

## Tayyor bo'lganda

- `grep -rn "shared/mock/sales\|useSalesStore\|salesStaff" src` — hech narsa; `npm run build` va seed ishlaydi.
