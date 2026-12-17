# Sessiya tokeni bazada, parolni admin beradi

Actor avval `x-user-id` sarlavhasidan olinardi: sarlavhani almashtirgan har kim istalgan xodim nomidan ishlay olardi. Endi har bir so'rov login orqali olingan sessiya tokeni bilan keladi.

- **Token** tasodifiy, bazada faqat xeshi turadi (`Session`). Muddati 12 soat, faollik uni uzaytirmaydi. `Authorization: Bearer` sarlavhasida yuboriladi.
- **Parolni admin beradi** (`admin: 'all'`): vaqtinchalik, bir marta ko'rsatiladi, birinchi kirishda almashtiriladi. Unutilganda ham shu yo'l.
- **Birinchi admin** serverning o'zida `npm run admin:create` bilan yaratiladi.
- **Rolsiz yoki ishlamayotgan xodim** kira olmaydi; ochiq sessiyasi ham keyingi so'rovda rad etiladi.
- **`x-user-id`** faqat `AUTH_DEV_HEADER=true` va `NODE_ENV` production bo'lmaganda ishlaydi (frontenddagi rol almashtirgich uchun).

## Considered Options

- **JWT.** Rad etildi: bo'shatilgan yoki roli olingan xodim darhol chiqarilishi kerak, buning uchun har so'rovda baza baribir o'qiladi.
- **httpOnly cookie.** Hozircha rad etildi: frontend va API turli origin'da va ichki tarmoqda HTTPS yo'q, brauzer bunday cookie'ni yubormaydi.
- **Parolni email havolasi bilan tiklash.** Keyinroq: pochta xizmati yo'q.
- **Admin bo'lmasa tizim hammaga ochiq** (avvalgi boshlang'ich sozlash rejimi). Rad etildi: login bor serverda parolsiz to'liq ruxsat qolib ketardi. Bu rejim faqat dev'da ishlaydi.

## Consequences

- Yangi endpoint standart holatda yopiq; ochig'i `@Public()` bilan belgilanadi.
- Token frontendda `localStorage` da turadi, XSS bo'lsa o'qilishi mumkin. HTTPS va bitta origin bo'lganda cookie'ga o'tish ma'qul.
- `/uploads/...` fayllari avval login ortida emas edi; sales-zanjir 02-tiketda yopildi (`GET /api/files`, ruxsat bilan).
