# Frontend: Davomat, Tabel, Signallar, Boshqaruv paneli va Admin sozlamalari API'ga

Status: resolved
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

## Comments

**2026-12-14 — bajarildi.**
- Backend: `GET /hr/dashboard` endi `topCandidates`, `absentByType`, `overdueReports`, `salaryFund` (maosh ruxsatisiz `null`) ham qaytaradi; davomat jadvalidagi xodimda `departmentId` bor (bo'lim filtri uchun). e2e: dashboard fond tekshiruvi `generators.e2e-spec.ts`da.
- Frontend: Davomat (oy/bo'lim tanlash, "Kunni kiritish" oynasi, katakni tahrirlash, signallar ro'yxati), Tabel (tuzish/qayta hisoblash, yopish → tasdiqlash → qabul qilish, farqlar, jami qatori), Boshqaruv paneli, Admin → "Ish vaqti va bayramlar" + nomzod manbalari API'dan, Bugungi ishlar → signallar API'dan, xodim kartasidagi davomat taqvimi API'dan. Bu sahifalarda `@/shared/mock/hr` faqat 11-ticketga qolgan qismlar uchun (suhbatlar, arizalar, buyruq turlari xodim kartasida).
- Brauzerda tekshirildi (4100/5175): HR kunni kiritdi (kechikish +20, erta ketish −20, kelmadi), dekabr tabeli tuzildi → HR yopdi → CEO tasdiqladi → Finance qabul qildi; panel (CEO fond 219 mln); admin ish vaqti saqlash, bayram qo'shish/o'chirish, manba qo'shish; signal yopish. Keyin qayta seed.
