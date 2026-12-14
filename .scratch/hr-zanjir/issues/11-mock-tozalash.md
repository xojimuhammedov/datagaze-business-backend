# HR mock'larini va ko'priklarni olib tashlash

Status: ready-for-agent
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
