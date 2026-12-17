# Yuklangan fayllar login ortida (HR va Sales)

Status: resolved
Blocked by: —

Spec: `../spec.md` (Q11); `docs/adr/0003-sessiya-tokeni-va-admin-bergan-parol.md` (Consequences)

## Muammo

`/uploads/...` statik: xodim rasmlari, hodisa fayllari (kasallik varaqalari) va hisobot fayllari havolasini bilgan har kim ochadi. Fayl nomi tasodifiy UUID, lekin havola xabar yoki brauzer tarixidan chiqib ketishi mumkin.

## Qilinadigan ish

- Statik `/uploads` o'rniga `GET /api/files/:kind/:name` — login va yozuvning ko'rish ruxsati tekshiriladi (hodisa fayli — hodisani ko'ra oladigan, hisobot fayli — hisobotni ko'ra oladigan xodim).
- Frontend: `fileUrl` o'rniga autentifikatsiyalangan yuklab olish (blob, token bilan). Rasm uchun ham.
- Sales uchun umumiy yuklash yordamchisi (25 MB, PDF/JPG/PNG/DOCX/XLSX): 07 va 06-tiketlar ishlatadi.
- Mavjud yozuvlardagi `/uploads/...` yo'llari o'zgarmaydi (endpoint yo'ldan nomni oladi).

## Tayyor bo'lganda

- Loginsiz yoki ruxsatsiz fayl so'rovi — 401/403. Brauzerda xodim rasmi va hodisa fayli ochiladi.

## Comments

**2026-12-17: bajarildi.**

- **Backend.** `main.ts` dagi statik `/uploads` olib tashlandi. `GET /api/files/:kind/:name` (`src/files/`): `kind` — `employees`, `events`, `reports`; nom faqat `<uuid>.<kengaytma>` (yo'l bilan chalkashtirib bo'lmaydi, aks holda 400). Ruxsat:
  - xodim rasmi — har qanday kirgan xodim;
  - hodisa fayli — hodisani ko'ra oladigan xodim (`canSee`, hodisalar bilan bir xil);
  - hisobot fayli — muallif (egasi yoki hodisa yaratuvchisi) yoki bo'lim doirasidagi xodim (Hisobotlar ro'yxati bilan bir xil).
  Javob: asl fayl nomi (`Content-Disposition`), `nosniff`, `Cache-Control: private`.
- **Umumiy yordamchi** `src/common/uploads.ts`: `UPLOADS_DIR`, `docUpload` (25 MB, PDF/JPG/PNG/WEBP/DOCX/XLSX), `storeUpload`. Sales 06 va 07-tiketlar shu bilan yuklaydi; ularning fayl turi (`kind`) va ruxsati o'sha tiketlarda qo'shiladi.
- **Frontend.** `fileUrl` o'rniga `fetchFile` (token bilan, blob): rasmlar — `useFileSrc` (Person, xodim kartasi va formasi), hujjatlar — `FileLink` (yangi oynada; popup bloklansa yuklab olinadi). Xato xabarlari: "Fayl topilmadi", "Bu faylni ko'rishga ruxsat yo'q".
- **Tekshirildi:** e2e `test/files.e2e-spec.ts` (egasi va o'z bo'lim boshlig'i — 200, boshqa bo'lim boshlig'i — 403, noto'g'ri nom — 400); lokal serverda eski `/uploads/...` — 404, tokensiz — 401; brauzerda xodim rasmi va hodisa fayli token bilan ochildi.

**Ochiq:**
- ~~Fayl ruxsati HR sahifalarini tekshirmaydi~~ — **yopildi** (2026-12-17, alohida commit): `HrAccessGuard` — HR API rolda kamida bitta HR sahifasi bo'lishini talab qiladi; HR sahifasiz rol hodisa va hisobotlarda faqat o'zinikini ko'radi (`actorFromRow` → `ownEventsOnly`), shu jumladan fayllar. Ochiq qoldirilganlar: bo'limlar, `employees/brief`, tasdiqlar, ish vaqti, bayramlar; `GET /hr/employees` — Sales admin uchun ham. Test: `test/hr-page-access.e2e-spec.ts`.
- Yangi oynada ochish brauzer panelida popup sifatida bloklandi; fayl token bilan kelishi tekshirildi, oyna ochilishi — foydalanuvchi brauzerida tekshirilmagan.
- Rasm `blob:` manzillari sahifa yopilguncha xotirada qoladi (kesh 30 daqiqa) — xodimlar soni kichik, sezilmaydi.
