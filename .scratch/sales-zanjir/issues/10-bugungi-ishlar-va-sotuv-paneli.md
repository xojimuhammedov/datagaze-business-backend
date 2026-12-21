# Bugungi ishlar va Sotuv paneli

Status: resolved
Blocked by: 09

Spec: `../spec.md` (Q3, Q16); TZ FR-01 … FR-03, FR-28 … FR-32

## Qilinadigan ish

- Backend: `/sales/today` TZ FR-01 bo'yicha to'liq (keyingi qadam, test tugashi, qayta aloqa, to'lov muddati, shartnoma tugashi); `/sales/dashboard/{kpi,funnel,products,risks}` — davr (oy, chorak, yil, ixtiyoriy), mahsulot, xodim filtrlari; o'tgan davr bilan solishtirish. `rep` — faqat o'zi.
- Frontend: `today/Page.tsx`, `dashboard/Page.tsx` mock'dan API'ga.

## Tayyor bo'lganda

- Seed ma'lumotida panel raqamlari qo'lda hisoblangan qiymatlarga mos (TZ qabul mezoni; test shu raqamlarni tekshiradi).

## Comments

**2026-12-21 — bajarildi** (09-ticketdan oldin, foydalanuvchi tanlovi bilan). Bugungi ishlar va panel bitimlarning joriy holatidan hisoblanadi, `Notification` modeli kerak emas. 09-ticket eslatma yozuvlarini keyin shu ro'yxatga qo'shadi (Q8).

- **Backend.**
  - Hisob-kitob sof funksiyalarda: `src/sales/sales-panel.ts` (unit testlari `sales-panel.spec.ts`). Ma'lumotni `PanelService` bir nechta so'rov bilan oladi. `pilotState` va `paymentState` `deal-metrics.ts` ga ko'chdi.
  - `GET /sales/today` — bitta ro'yxat: `{ kind, date, rule, title, amount, overdue, canAddActivity, deal }`, sanasi bo'yicha, muddati o'tganlar boshida (FR-03).
    - Ufq — 14 kun oldinga.
    - Turlar: keyingi qadam (R-01), qayta aloqa (R-02), test tugashi (R-03), muddati o'tgan test (R-04), to'lov muddati (R-06, kechiksa R-07), shartnoma tugashi (R-08, qoralamasiz).
    - Rejadagi test boshlanish kuni o'tgan bo'lsa — faol hisoblanadi.
    - Javobda yana `stalled` (R-05) va `openDeals`.
  - `GET /sales/dashboard/{kpi,funnel,products,risks}`: filtrlar `productId`, `ownerId`; `kpi` va `products` uchun `from`, `to` majburiy.
  - Oldingi davrni server hisoblaydi: butun oylar (oy, chorak, yil) — shuncha oy oldingisi; boshqa davr — shu uzunlikdagi oldingi kunlar.
  - **Ta'riflar (foydalanuvchi o'zgartirishi mumkin):**
    - Tushum — `paid` to'lovlar, `paidAt` davr ichida.
    - "Hozir testda" — faol yoki muddati o'tgan testi bor tashkilotlar soni, joriy holat.
    - Test xarajati — `pilotId` li xarajatlar, davr ichida.
    - Konversiya — yakunlangan testlardan bitimi `won` bo'lganlari, joriy holat.
    - Voronka — joriy holat, rad etilganlar oxirida.
    - Mahsulotlar kesimi: test va sotuv soni — joriy holat; tushum, xarajat (test + tender), sof natija — davr ichida. Nofaol, bitimsiz mahsulot ko'rsatilmaydi.
    - Xavflar: 14 kun harakatsiz; kechikkan to'lovlar (rad etilganlardan tashqari); 30 kunda tugaydigan shartnomalar; oxirgi 30 kundagi tender qaytishlari.
  - **Ruxsatlar:** Sales xodimi — faqat o'zi (`ownerId` e'tiborsiz), rahbar va admin — hammasi, Finance — 403. Avval `/sales/today` Finance'ga faoliyatlardagi keyingi qadamlarni berardi (Q6) — yopildi. Javobda `scope: 'own' | 'all'`.
- **Frontend.**
  - `today/` va `dashboard/` feature papkalari: har endpointga bitta hook.
  - Kalitlar bitim, pilot va to'lov o'zgarishlarida yangilanadi. Menyudagi "Bugungi ishlar" soni ham API'dan.
  - Qatordan bitim kartochkasiga o'tiladi. "Bajarildi"/"Faoliyat" — kartochkadagi API oynasi (`DealActivityDialog`), kontaktlar bitimdan.
  - Mock `ActivityDialog`, `buildAgenda`, `repItems` va `supportItems` olib tashlandi; mock ma'lumot fayli o'zgarmadi.
- **Tekshirildi.**
  - unit: 113 ta test.
  - e2e: barcha 19 fayl. Yangi `test/sales-panel.e2e-spec.ts` o'z mahsuloti va bitimlari bilan qo'lda hisoblangan raqamlarni tekshiradi (TZ qabul mezoni) va ruxsatlarni. `sales-access.e2e` yangi javob shakliga moslandi.
  - Brauzerda:
    - Nilufar — ro'yxat, "Bajarildi" bilan faoliyat (ro'yxat va menyu soni yangilandi), panel faqat o'ziniki.
    - Aziz (CEO) — xodim filtri; Nilufar va Otabek tushumi yig'indisi umumiyga teng.
    - Finance — `/sales/today` so'rovi yuborilmaydi.
- **Ochiq.**
  - Demo rejim fixture'lari yangi endpointlarni qamramaydi — `scripts/record-demo.mjs` bilan qayta yozish kerak.
  - `reports/summary` o'zgarmadi (11-tiket).
