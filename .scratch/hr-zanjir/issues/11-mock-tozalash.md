# HR mock'larini va ko'priklarni olib tashlash

Status: resolved
Blocked by: 04, 05, 07, 10

Spec: `../spec.md` (Q8, Q17)

Repo: `datagaze-business` (va backend seed).

## Qilinadigan ish

- `shared/helpers/access.ts`: `approvalsFor`, `inScope`, `ApprovalInterface` o'chiriladi.
- `employees/helpers/normEmployee.ts`: `legacyId` ko'prigi (email bo'yicha mock ID) o'chiriladi. `EmployeeInterface.legacyId`, `roleView` dagi `legacyId ?? id`, `DEMO[...].userId` ga bog'liq qismlar UUID'ga o'tadi.
- `shared/components/atoms/Person.tsx` mock `emp`/`pos` o'rniga xodim obyektini prop sifatida oladi.
- `shared/mock/hr.ts`: HR sahifalari ishlatmaydigan qismlar o'chiriladi. Backend seed (`AGENTS.md`: mock'lar seed manbai) uchun kerakli massivlar qoladi yoki seed'ga ko'chiriladi — qaysi biri tanlansa, `AGENTS.md` yangilanadi.
- Sales sahifalari `legacyId` ishlatsa — ular uchun ko'prik Sales moduliga ko'chiriladi yoki shu tiketda UUID'ga o'tkaziladi (grep bilan aniqlash).

## Tayyor bo'lganda

- `grep -rn "shared/mock/hr" src/pages/hr src/shared src/layouts` — hech narsa.
- `grep -rn "legacyId" src` — hech narsa (yoki faqat Sales uchun aniq hujjatlangan joy).
- `npm run build` xatosiz, seed ishlaydi.

## Comments

**2026-12-15: bajarildi.**

- **Seed.** HR mock'i frontenddan o'chirildi, seed ma'lumoti `prisma/seed-data/hr.ts` ga ko'chirildi (xodimlarga biriktirilgan rollar ham). Rollar va Sales ma'lumoti hali frontenddan olinadi. `AGENTS.md` va `docs/agents/database.md` yangilandi.
- **Ko'prik.** `legacyId` yo'q. Sales mock'lari xodimlarga e1… ID'lari bilan ishora qilgani uchun bitta hujjatlangan joy qoldi: `src/pages/sales/helpers/salesStaff.ts` (email orqali). Sales API'ga o'tganda o'chiriladi.
- **Rol foydalanuvchisi** endi rolga biriktirilgan ishlayotgan xodimlarning birinchisi (avval mock'dagi "odatiy" xodim edi). Shuning uchun Bo'lim boshlig'i roli Dilshod emas, Bekzod bilan ochiladi.
- **Bugungi ishlar.** Suhbatlar va kuchli nomzodlar ham API'dan. Buning uchun `GET /hr/interviews?date=` qo'shildi (bo'lim doirasi bilan). Menyudagi "Kiruvchi xabarlar" soni ham haqiqiy.
- `Attendance.flag` ustuni o'chirildi (09-tiketda ishlatilmay qolgan edi) — **migratsiya bor**.
