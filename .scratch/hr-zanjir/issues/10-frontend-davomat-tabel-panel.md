# Frontend: Davomat, Tabel, Signallar, Boshqaruv paneli va Admin sozlamalari API'ga

Status: ready-for-agent
Blocked by: 09

Spec: `../spec.md` (Q5, Q13–Q16, Q18, Q26)

Repo: `datagaze-business`.

## Qilinadigan ish

- `attendance/Page.tsx`: mock `attendanceFor`, `signals` o'rniga API. Davomat kiritish (`timesheet: 'prepare' | 'all'`), signalni yopish (`closeFlag`).
- `timesheet/Page.tsx`: tabellar ro'yxati, oy tabeli, "Oy tabelini tuzish" va qayta hisoblash, holat o'tishlari roliga qarab.
- `dashboard/Page.tsx` ("Boshqaruv paneli"): `GET /hr/dashboard`. Mock `employees`, `vacancies`, `applications` ishlatilmaydi.
- `admin/Page.tsx`: ish vaqti va bayram kunlari kartalari (`admin: 'all'`); mock `orderTypes`, `sources` o'rniga API (`/hr/dictionaries`).
- `today/Page.tsx` dagi signallar bloki API'dan.

## Tayyor bo'lganda

- HR davomat kiritadi → ertasi kun signal Davomat sahifasida ko'rinadi → HR oy tabelini tuzadi → CEO tasdiqlaydi → Finance qabul qiladi.
- Ko'rsatilgan sahifalarda `@/shared/mock/hr` importi qolmaydi.
