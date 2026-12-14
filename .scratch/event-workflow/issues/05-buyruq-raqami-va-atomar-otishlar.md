# Buyruq raqami poygasi va atomar bo'lmagan holat o'tishlari

Status: needs-triage

Spec: `../spec.md` (Q15). Arxitektura ko'rib chiqishidagi 5-nomzod.

- `nextOrderNumber` (`src/hr/events.service.ts:382-387`) `@unique` ustunda "max + 1" usulini ishlatadi. Ikki rahbar bir vaqtda tasdiqlasa, umumiy 409 xatosi chiqadi.
- `reject`, `submit`, `reviewOrder`, `cancelOrder`, `submitReport` va `setTimesheetStatus` holatni tekshirish va yangilashni tranzaksiyasiz bajaradi. Shu sabab ikki parallel so'rov ikkalasi ham tekshiruvdan o'tishi mumkin.
- Kutilayotgan yo'nalish: shartli `updateMany where status in …` va buyruq raqami uchun sequence yoki qayta urinish. Qaror triage'da qabul qilinadi.
