# Yuklangan fayllar login ortida (HR va Sales)

Status: ready-for-agent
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
