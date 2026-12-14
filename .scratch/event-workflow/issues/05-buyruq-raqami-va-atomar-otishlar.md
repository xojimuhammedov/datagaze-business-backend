# Buyruq raqami poygasi va atomar bo'lmagan holat o'tishlari

Status: resolved

Spec: `../spec.md` (Q15). Arxitektura ko'rib chiqishidagi 5-nomzod.

- `nextOrderNumber` (`src/hr/events.service.ts:382-387`) `@unique` ustunda "max + 1" usulini ishlatadi. Ikki rahbar bir vaqtda tasdiqlasa, umumiy 409 xatosi chiqadi.
- `reject`, `submit`, `reviewOrder`, `cancelOrder`, `submitReport` va `setTimesheetStatus` holatni tekshirish va yangilashni tranzaksiyasiz bajaradi. Shu sabab ikki parallel so'rov ikkalasi ham tekshiruvdan o'tishi mumkin.
- Kutilayotgan yo'nalish: shartli `updateMany where status in …` va buyruq raqami uchun sequence yoki qayta urinish. Qaror triage'da qabul qilinadi.

## Answer

- Holat o'tishlari shartli yangilash bilan: `updateMany({ where: { id, status: <o'qilgan holat> } })`. 0 qator bo'lsa → 409 ("Holat boshqa so'rov bilan o'zgardi"). Yordamchi: `src/common/transition.ts` (`claimed`).
  - Qamrov: hodisa `submit`, `approve`, `reject`, `cancel`; buyruq `reviewOrder`, `signOrder`, `cancelOrder`; hisobot `submitReport`, `reviewReport`; tabel `setTimesheetStatus`.
  - Faqat `$transaction` ga o'rash yetarli emas: Postgres READ COMMITTED da ikki tranzaksiya baribir bir xil holatni o'qiydi.
- Buyruq raqami: prefiks bo'yicha `pg_advisory_xact_lock(hashtext(prefix))` — tranzaksiya oxirigacha navbat. P2002 da qayta urinish tanlanmadi: Postgres xatodan keyin tranzaksiyani bekor qiladi.
- Sales (to'lov, pilot) bu tiketga kirmaydi.
- E2e: bir hodisani ikki kishi parallel tasdiqlaydi → bittasi o'tadi; ikki buyruq parallel yaratiladi → raqamlar har xil (qulfsiz bu test yiqiladi).
