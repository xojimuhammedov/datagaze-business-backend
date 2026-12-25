# Datagaze CRM — Backend

NestJS 12 + Prisma 7 + PostgreSQL 17 (OrbStack/Docker). HR va Sales modullari uchun REST API.

## Ishga tushirish

```bash
cd backend
npm install            # .npmrc: legacy-peer-deps=true
npm run db:up          # Postgres container (OrbStack) — localhost:5433
npm run db:deploy      # migratsiyalarni qo'llash
npm run db:seed        # demo ma'lumot (BAZANI TOZALAYDI): HR — prisma/seed-data, rollar va Sales — ../datagaze-business/src/shared/mock
npm run start:dev      # API: http://localhost:4000/api · Swagger: http://localhost:4000/docs
```

`.env` namunasi — `.env.example`.

## Skriptlar

| Skript | Vazifasi |
| --- | --- |
| `db:up` / `db:down` | Postgres containerni yoqish / o'chirish (ma'lumot `pgdata` volume'da saqlanadi) |
| `db:migrate` | Schema o'zgarganda yangi migratsiya (`prisma migrate dev`) |
| `db:seed` | Bazani tozalab, mock ma'lumotlar bilan qayta to'ldirish |
| `db:reset` | Bazani butunlay qayta yaratish + seed |
| `db:studio` | Prisma Studio — ma'lumotlarni brauzerda ko'rish |
| `db:psql` | Bazaga psql (`npm run db:psql -- -c 'select 1'`) |
| `db:migration:new` | Schema farqidan so'rovsiz migratsiya yaratish (`npm run db:migration:new -- <nom>`) |
| `admin:create` | Birinchi admin yoki uni tiklash: `npm run admin:create -- email ["Familiya Ism"]` — to'liq admin rol va vaqtinchalik parol beradi |
| `check` | tsc + lint + unit testlar (CI ham shuni ishlatadi) |
| `test:e2e` | API testlari (seed qilingan bazaga qarshi, ma'lumotni o'zgartirmaydi) |

## Tuzilma

```
prisma/
  schema.prisma        # 40+ model: HR (xodim, vakansiya, hodisa, buyruq, tabel...) va Sales (bitim, pilot, tender, shartnoma, to'lov...)
  migrations/
  seed.ts              # HR: seed-data/hr.ts; rollar va Sales: ../datagaze-business/src/shared/mock/{roles,sales}.ts — ID'lar mock bilan bir xil (dl8, k1)
src/
  auth/                # /api/auth — login, sessiya, parol; global AuthGuard
  admin/               # /api/admin — rollar va ruxsatlar katalogi (permissions.ts = ../datagaze-business/src/shared/mock/roles.ts nusxasi)
  common/              # zod yordamchilari, sana, actor va ruxsatlar, Prisma xato filtri
  prisma/              # PrismaService (adapter-pg)
  hr/                  # /api/hr/...
  sales/               # /api/sales/...
```

## Asosiy endpointlar

**Auth** — `/api/auth`
- `POST login` (`email`, `password`) → `{ token, expiresAt }`; keyingi so'rovlar `Authorization: Bearer <token>` bilan. Sessiya 12 soat, 5 ta xato urinishdan keyin hisob 15 daqiqa qulflanadi
- `GET me`, `POST logout`, `POST password` (`current`, `next`)
- `POST employees/:id/password` — vaqtinchalik parol berish / tiklash (`admin: 'all'`); xodim birinchi kirishda almashtiradi
- Ochiq endpointlar: `/health`, `/api`, `auth/config`, `auth/login`. Qolgan hammasi login talab qiladi
- `AUTH_DEV_HEADER=true` — faqat lokal dev: parolsiz, `x-user-id` sarlavhasi bilan. `NODE_ENV=production` da ishlamaydi

**Admin** — `/api/admin`
- `GET permissions` — rol muharriri uchun katalog: HR sahifalari, amallar va ularning ruxsat etilgan qiymatlari, Sales darajalari
- `roles` (filtr: `active`), `roles/:id` (biriktirilgan xodimlar bilan), `POST`, `PATCH`, `DELETE` — tizim rolini va xodimi bor rolni o'chirib bo'lmaydi; yagona to'liq admin rolni faolsizlantirib yoki admin ruxsatini olib bo'lmaydi; `can`/`pages` katalogdan tashqari bo'lsa — 400

**Sales** — `/api/sales`
- `organizations`, `organizations/:id`, `organizations/:id/contacts`, `contacts/:id`
- `deals` (filtr: `ownerId`, `stage`, `status`, `orgId`, `productId`, `q`), `deals/:id` (to'liq karta), `deals/stages`
- `POST deals/:id/stage` — bosqich o'zgartirish. Kirish shartlari shu so'rovda yuboriladi va bitta tranzaksiyada bajariladi: `activity` (Aloqa/Prezentatsiya), `pilot`, `purchaseMethod`, `tender`, `contract` (to'lov rejasi 30/70 avtomatik), `reasonId`+`comment`+`recontactDate` (Rad etildi). Qoidalar frontenddagi `checkTransition` bilan bir xil.
- `deals/:id/transfer`, `/activities`, `/pilots`, `/tender`, `/contracts`, `/expenses`, `/attachments`
- `pilots` (+`extend`, `close`, `clickup`), `tenders/:id/stage` (orqaga qaytishda sabab majburiy)
- `payments` (+`received`, `confirm` — avans tasdiqlansa bitim avtomatik «Faol mijoz»ga o'tadi)
- `organizations/export`, `organizations/import-template`, `POST organizations/import` (`?apply=true` — saqlash) — `.xlsx`
- `reports/{plus-minus,pilots,lost,sources}?from=&to=` (filtr: `productId`, `ownerId`; plus/minus: `by=product|org|owner|month`; `format=xlsx` — fayl)
- `reminder-rules`, `PUT reminder-rules/:code` (Sales admin) — eslatma qoidalari R-01…R-11. Eslatmalar: `/api/notifications` (+`:id/read`, `read-all`)
- `today`, `dashboard/{kpi,funnel,products,risks}`, `audit`, `dictionaries`

**HR** — `/api/hr`
- `departments` (`isActive`, `DELETE` — bog'langan xodim/lavozim/vakansiya bo'lsa 409), `positions?departmentId=&active=` (shunday), `employees?roleId=` (+`salary`, `dismiss`). Xodim yaratish/tahrirlashda: lavozim tanlangan bo'limga tegishli, bo'lim/lavozim/rol faol bo'lishi shart
- `vacancies` (+`status`), `candidates`, `applications` (+`status`, `interviews`), `interviews/:id`, `inbox`
- `events` (+`approve` → 1/2-tasdiq → buyruq qoralamasi, `reject`, `cancel`), `orders` (+`review`, `sign`, `cancel`), `reports` (+`submit`, `accept`, `return`)
- `attendance?month=YYYY-MM`, `timesheets/:month` (+`status`), `signals`, `checklists`, `checklist-items/:id`
- `dashboard`, `approvals`, `dictionaries`, `ai-log`

Amal bajaruvchi (actor) — tizimga kirgan xodim. HR va Admin ruxsatlari serverda tekshiriladi; Sales bitim endpointlarida rol ruxsatlari hali tekshirilmaydi (faqat login).

Pul summalari so'mda (`BigInt`), JSON'da oddiy son. Sanalar `YYYY-MM-DD`, vaqt `YYYY-MM-DDTHH:mm` (offset bo'lmasa Toshkent vaqti).
