# Sales zanjiri: mock'dan API'ga va TZ'ning qolgan qismi

Status: ready-for-agent

Manba: `~/Downloads/Sales moduli texnik topshiriq (TZ).pdf` (2026-12-01). FR raqamlari va R-kodlar shu hujjatdan.

## Muammo

Sales sahifalari (tashkilotlar, bitimlar, pilotlar, to'lovlar, panel, hisobotlar) to'liq frontend mock'ida ishlaydi (`src/shared/store/useSalesStore.ts`, `src/shared/mock/sales.ts`). Kiritilgan ma'lumot sahifa yangilanganda yo'qoladi. Faqat mahsulotlar, lid manbalari va rad sabablari API'ga ulangan.

Backendda Sales API'ning katta qismi bor: bosqich o'tishlari va kirish shartlari, pilot, tender, shartnoma va to'lov rejasi (30/70), Finance tasdig'i (avans → "Faol mijoz"), audit. Lekin:

- **Ruxsatlar yo'q.** Endpointlar faqat login talab qiladi. Har qanday kirgan xodim istalgan bitimni o'zgartira oladi, Sales xodimi to'lovni o'zi tasdiqlay oladi.
- **TZ'ning qismlari yo'q:** yillik yangilanish (FR-27), eslatmalar (6-bo'lim), Excel import/eksport (FR-04, FR-06, FR-33), haqiqiy fayl yuklash (shartnoma, chek, bitim fayllari), rahbar paneli va hisobotlar (FR-28…FR-36), to'lov muddatini tahrirlash (FR-25), tashkilotni o'chirish.
- **Fayllar** (`/uploads/...`, HR'dagi kasallik varaqalari ham) login ortida emas.
- Frontend `salesStaff.ts` ko'prigi orqali xodimlarni mock ID'lari (`e7`) bilan bog'laydi.

## Qarorlar (2026-12-17)

| # | Qaror |
|---|---|
| Q1 | Ish tartibi: avval server ruxsatlari, keyin ekranlar TZ'ning 3 bosqichi bo'yicha (MVP → pul va nazorat → rahbar ko'rinishi). Oxirida ko'prik o'chiriladi. **2026-12-21 o'zgardi:** mock ma'lumot o'chirilmaydi — bitta alohida faylda (`shared/mock/sales.ts`) qoladi, seed va demo shundan foydalanadi (12-tiket). |
| Q2 | Ruxsatlar TZ 2-bo'lim jadvali bo'yicha va frontenddagi `SALES_LEVELS` (rep, manager, finance, admin) bilan bir xil. Backend ham shu jadvalni tekshiradi; javoblarda amal belgilari bo'ladi (`canEdit`, `canMoveStage`…), HR'dagidek frontendda qoida nusxasi bo'lmaydi. |
| Q3 | Sales xodimi barcha bitimlarni ko'radi, lekin faqat o'zi mas'ul bo'lganlarini o'zgartiradi (TZ). "Bugungi ishlar", panel va hisobotlarda — faqat o'z ko'rsatkichlari. |
| Q4 | **Sales rahbari** — ko'radi, mas'ulni almashtiradi, izoh qoldiradi (faoliyat turi `note`). Ma'lumot kiritmaydi. |
| Q5 | Seed: "Bo'lim boshlig'i" roli Sales darajasini yo'qotadi. Alohida **"Sotuv bo'limi boshlig'i"** roli (`sales: 'manager'`) yaratilib, Sotuv bo'limi boshlig'iga biriktiriladi. Boshqa bo'lim boshliqlari Sales'ni ko'rmaydi. |
| Q6 | **Finance** — tashkilot, bitim, pilot va shartnomalarni ko'radi (faoliyatlarni emas), to'lovni tasdiqlaydi, xarajat toifalarini yuritadi, moliyaviy hisobotlarni ko'radi. |
| Q7 | Bitim mas'uli bo'la oladigan xodim — roli faol va `sales` darajasi `rep` yoki `admin` bo'lgan ishlayotgan xodim. Pilotdagi mas'ul tex support — istalgan ishlayotgan xodim. |
| Q8 | **Eslatmalar tizim ichida**: R-01…R-11 cron orqali `Notification` yozuvlariga aylanadi, "Bugungi ishlar" va sarlavhadagi qo'ng'iroqcha belgisida ko'rinadi. Push, FCM va Telegram — keyinroq (ma'lumot modeli kanal qo'shishga to'sqinlik qilmaydi). |
| Q9 | **ClickUp keyinroq.** Hozircha vazifa CRM'ning o'zida (`ClickupTask`), holati qo'lda o'zgartiriladi. API va webhook — token va tashqi HTTPS manzil bo'lganda. |
| Q10 | **Excel — haqiqiy `.xlsx`**, backendda bitta kutubxona (`exceljs`). Frontendga kutubxona qo'shilmaydi: fayl backenddan yuklab olinadi va backendga yuboriladi. |
| Q11 | **Fayllar** — HR'dagi kabi diskka (`uploads/`), 25 MB gacha. Barcha yuklangan fayllar (HR ham) login ortiga o'tadi: statik `/uploads` o'rniga tekshiruvli yuklab olish endpointi. |
| Q12 | **Tashkilotni o'chirish** faqat bitimi yo'q bo'lsa (xato kiritilgan yozuv, 409 aks holda). TZ'dagi soft delete hozircha kerak emas. |
| Q13 | **Audit**: hozirgi "amal matni" saqlanadi; `PATCH` (bitim, tashkilot) o'zgargan maydonlarni "eski → yangi" ko'rinishida yozadi. |
| Q14 | **Yangilanish (FR-27)**: shartnoma tugashiga 14 kun qolganda cron bitimni `renewal` ga o'tkazadi va keyingi yil shartnomasining qoralamasini yaratadi (`yearNo + 1`, `parentId`, summa = 1-yil summasining 30%, bitta `support` to'lovi). Support to'lovi tasdiqlansa qoralama faollashadi va bitim yana `active`. To'lanmasa nima bo'lishi (`churned`) — TZ 11-bo'lim, rejaga kirmaydi. |
| Q15 | Ro'yxatlarda sahifalash (`page`, `page_size`) hozir kerak emas: bitimlar soni yuzlab. 1000 dan oshganda qo'shiladi. |
| Q16 | Atamalar: `GLOSSARY.md` (Sales bo'limi). TZ'dagi "Rahbar paneli" → **Sotuv paneli** (HR'dagi "Rahbar" = CEO bilan aralashmasligi uchun). |

## Ruxsatlar jadvali (Q2–Q6)

| Amal | rep | manager | finance | admin |
|---|---|---|---|---|
| Tashkilot, kontakt: ko'rish | ha | ha | ha | ha |
| Tashkilot, kontakt: yaratish, tahrirlash, import | ha | — | — | ha |
| Tashkilotni o'chirish (bitimsiz) | — | — | — | ha |
| Bitim yaratish | o'zi mas'ul | — | — | ha |
| Bitim: tahrirlash, bosqich, rad etish, qayta ochish | o'zi mas'ul | — | — | ha |
| Mas'ulni almashtirish | — | ha | — | ha |
| Faoliyat qo'shish | o'z bitimida | faqat izoh (`note`) | — | ha |
| Faoliyatlarni ko'rish | ha | ha | — | ha |
| Pilot, xarajat, ClickUp vazifasi | o'z bitimida | — | — | ha |
| Tender bosqichi | o'z bitimida | — | — | ha |
| Shartnoma, to'lov muddati, fayl | o'z bitimida | — | — | ha |
| To'lov "keldi" | o'z bitimida | — | — | ha |
| To'lovni tasdiqlash | — | — | ha | ha |
| Bugungi ishlar, panel, hisobotlar | o'zi | hammasi | moliyaviy | hammasi |
| Spravochniklar | — | — | xarajat toifalari | hammasi |

Ruxsatsiz amal — 403. Sales darajasi yo'q rol — `/api/sales/*` ning hammasiga 403.

## Tiketlar

1. `issues/01-sales-ruxsatlari.md`
2. `issues/02-fayllar-login-ortida.md`
3. `issues/03-tashkilotlar-va-kontaktlar.md` (blocked by 01)
4. `issues/04-tashkilotlar-excel.md` (blocked by 03)
5. `issues/05-bitimlar-va-faoliyatlar.md` (blocked by 01)
6. `issues/06-test-pilot.md` (blocked by 05)
7. `issues/07-tender-shartnoma-tolov.md` (blocked by 02, 05)
8. `issues/08-yillik-yangilanish.md` (blocked by 07)
9. `issues/09-eslatmalar.md` (blocked by 05, 06, 07)
10. `issues/10-bugungi-ishlar-va-sotuv-paneli.md` (blocked by 09)
11. `issues/11-hisobotlar.md` (blocked by 04, 10)
12. `issues/12-sales-mock-tozalash.md` (blocked by 03–11)
