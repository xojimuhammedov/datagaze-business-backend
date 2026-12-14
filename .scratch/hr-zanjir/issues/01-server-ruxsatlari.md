# Server ruxsatlari, maoshni yashirish va ko'rish doirasi

Status: resolved

Spec: `../spec.md` (Q1, Q7, Q8, Q12, Q26 va "Ruxsatlar jadvali")

## Qilinadigan ish

- **Rol almashtirgich manbai.** Frontend actorni xodimlar ro'yxatidan topadi: `App.tsx` va `useRole` `useGetEmployees()` ni chaqiradi, keyin `setActingUserId`. Agar `GET /hr/employees` actor talab qilsa, birinchi yuklanishda actor hech qachon paydo bo'lmaydi. Shuning uchun autentifikatsiyagacha (12) alohida `GET /hr/employees/brief` qo'shiladi: actorsiz, faqat `id, fullName, roleId, departmentId, status`, maoshsiz va doirasiz. `App.tsx` va `useRole` shu endpointga o'tadi. `GET /admin/roles` ham hozircha actorsiz qoladi.
- `StaffController` dagi barcha endpointlarga `@Actor(ActorAccessPipe)` qo'shish. Ruxsatlar spec'dagi jadval bo'yicha:
  - xodim CRUD, rasm, bo'shatish — `addEmployee`;
  - maosh — `salary: 'edit'`;
  - bo'lim va lavozim CRUD — `admin: 'all'`.
- Javobdagi `Employee.salary` va `salaryHistory`: `salary` ruxsati yo'q actor uchun olib tashlanadi. `hideSalary` ni xodim maydonlariga ham kengaytirish.
- `EventsController`: buyruq, hodisa hisoboti endpointlariga actor va ruxsat qo'shish. `signOrder` — `requireCan(a, 'signOrder')`; hisobot topshirish — hodisa egasi yoki yaratuvchi.
- `WorkforceController`: signal yopish — `closeFlag`; tabel holati — o'tishga qarab `timesheet` qiymati (spec jadvali; `returned→closed` va `returned→draft` — `prepare`); cheklist bandi — `addEmployee` yoki `admin: 'all'`.
- `RecruitingController`: nomzod, ariza holati, suhbat — `candidate: 'full'`.
- Ro'yxatlarni ko'rish doirasi bilan filtrlash (Q8): `scope: 'dept'` bo'lsa faqat actor bo'limi. Bu xodimlar, buyruqlar, hodisa hisobotlari, davomat, tabel qatorlari, signallar va cheklistlarga taalluqli. `/hr/dashboard` ham doira bo'yicha hisoblanadi.
- `DELETE /employees/:id` (Q12): hodisasi, buyrug'i yoki davomati bor xodim uchun 409.
- Ruxsatlar uchun unit testlar (`access.spec.ts` uslubida) va har bir modul uchun kamida bitta e2e 403 testi.
- Frontend (`datagaze-business`):
  - `EMPLOYEE_KEYS` ga actor qo'shiladi (`EVENT_KEYS` kabi). Aks holda rol almashtirilganda keshdan maoshli ro'yxat ko'rinadi.
  - `EmployeeResponse.salary` ixtiyoriy bo'ladi (`salary?: number`), maosh ko'rsatiladigan joylar maydon yo'qligiga chidamli bo'lishi kerak.
  - `inScope` (mock) ishlatiladigan sahifalar shu tiketda tegilmaydi — ular 04, 07, 10-tiketlarda API'ga o'tadi.

## Tayyor bo'lganda

- `GET /hr/employees/brief` sarlavhasiz ishlaydi va maosh qaytarmaydi; rol almashtirgich undan foydalanadi.
- `GET /hr/employees` sarlavhasiz — 400; `salary: null` rolli actor bilan — javobda `salary` yo'q.
- `signOrder` ruxsatisiz actor bilan `POST /hr/orders/:id/sign` — 403.
- Bo'lim boshlig'i boshqa bo'lim xodimini ro'yxatda ko'rmaydi.
- `npm run check` o'tadi.

## Comments

**2026-12-14 — bajarildi (backend + frontend, `hr-zanjir` branchlari).** Spec'dan tashqari qo'shilganlar:

- **Boshlang'ich sozlash (`SetupActorPipe`).** Bazada to'liq admin rolli faol xodim bo'lmasa, sozlash endpointlari (rollar, bo'limlar, lavozimlar, xodimlar) sarlavhasiz so'rovni vaqtincha to'liq admin sifatida qabul qiladi. Aks holda tizimni birinchi marta sozlab bo'lmasdi (umumiy dev serverda ham admin xodim yo'q).
- **Rollar (`/admin/roles`) yozish** — `admin: 'all'`. Avval himoyasiz edi.
- **Xodimga rol berish yoki rolini o'zgartirish** — faqat `admin: 'all'`. Aks holda `addEmployee` egasi (HR) o'ziga admin rolini bera olardi.
- **`Employee.salary` nullable** (07-tiketdan ko'chirildi): `salary: 'edit'` siz yaratilgan xodim maoshsiz saqlanadi, maosh tarixiga yozuv tushmaydi.
- **Javoblardagi ichki xodim** (buyruq, cheklist, tabel qatori) — `omit: { salary: true }`.
- **`POST /hr/dictionaries/sources`** — `candidate: 'full'` yoki `admin: 'all'`.
- e2e fayllar ketma-ket ishlaydi (`fileParallelism: false`): sozlash rejimi butun bazaga bog'liq, fayllar rollarni vaqtincha o'zgartiradi.

Keyinga qoldi:
- GET ro'yxatlar sahifa ruxsati (`pages`) bilan cheklanmagan, faqat doira bilan. Masalan, rolsiz yoki Sales xodimi buyruqlar ro'yxatini (maoshsiz) o'qiy oladi.
- Nomzodning `expectedSalary` maydoni yashirilmaydi.

**Deploy:** frontend `GET /hr/employees/brief` ni chaqiradi — backend bilan bir vaqtda chiqishi kerak.
