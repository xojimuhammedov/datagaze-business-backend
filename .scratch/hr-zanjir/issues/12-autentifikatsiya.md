# Autentifikatsiya (production'dan oldin majburiy)

Status: resolved
Blocked by: 11

Spec: `../spec.md` (Q28)

## Muammo

Hozir actor faqat `x-user-id` sarlavhasidan olinadi. 01-tiketdagi barcha ruxsatlarni sarlavhani almashtirib chetlab o'tish mumkin, frontenddagi rol almashtirgich esa istalgan rolni beradi.

## Qilinadigan ish (alohida grilling kerak)

- Login usuli (parol + token, SSO va h.k.), parolni tiklash, sessiya muddati.
- `ActorAccessPipe` actorni tokendan oladi; `x-user-id` faqat dev rejimida qoladi yoki o'chiriladi.
- Frontend: login sahifasi, rol almashtirgich faqat dev rejimida.
- `pending_hire` va `dismissed` xodim kira olmaydi.

## Tayyor bo'lganda

- Production build'da `x-user-id` sarlavhasi e'tiborsiz qoldiriladi.

## Qarorlar (2026-12-15)

| Savol | Qaror |
|---|---|
| Login usuli | Parol + token (Q28) |
| Birinchi parol va tiklash | Admin beradi: vaqtinchalik, birinchi kirishda almashtiriladi |
| Sessiya muddati | 12 soat, faollik uzaytirmaydi |
| `x-user-id` va rol almashtirgich | Faqat dev'da, serverda `AUTH_DEV_HEADER=true` bilan; standart — o'chiq, production'da doim o'chiq |

Sabablari va rad etilgan variantlar: `docs/adr/0003-sessiya-tokeni-va-admin-bergan-parol.md`.

## Comments

**2026-12-15: bajarildi.**

- **Backend.** `src/auth/`: global `AuthGuard`, `Credential` va `Session` jadvallari (**migratsiya bor**), `/api/auth/{config,login,me,logout,password}`, `POST /api/auth/employees/:id/password` (`admin: 'all'`). 5 ta ketma-ket xato paroldan keyin hisob 15 daqiqa qulflanadi. Rolsiz, bo'shatilgan va qabul kutilayotgan xodim kira olmaydi, ochiq sessiyasi ham keyingi so'rovda 401 oladi. Yangi kutubxona qo'shilmadi.
- **Birinchi admin:** `npm run admin:create -- email ["Familiya Ism"]`. Seed'da login sinash uchun `SEED_PASSWORD=...`.
- **Frontend.** Login sahifasi, vaqtinchalik parolni majburiy almashtirish, foydalanuvchi menyusi (parol, chiqish), xodim kartasida "Parol berish". Kirgan xodim va uning roli `/auth/me` dan. Rol almashtirgich production build'ga kirmaydi.
- **Testlar.** `test/auth.e2e-spec.ts` dev sarlavhasi o'chiq holatda ishlaydi. Brauzerda tekshirildi: xato parol, vaqtinchalik parol, parol berish, chiqish, sessiya tugashi, dev rejimi.

**Ochiq:**
- `/uploads/...` fayllari (kasallik varaqalari ham) login ortida emas: nomi tasodifiy UUID, lekin havolani bilgan odam ochadi.
- Sales bitim endpointlari endi login talab qiladi, lekin Sales darajasi (`rep`, `manager`, …) serverda tekshirilmaydi. Sales sahifalari API'ga o'tganda qilinadi.
