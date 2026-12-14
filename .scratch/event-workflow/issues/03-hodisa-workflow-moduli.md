# Hodisa workflow moduli

Status: resolved
Blocked by: 01, 02

Spec: `../spec.md` (Q1, Q3, Q4, Q5, Q8, Q10–Q13 va "Tasdiqlovchi jadvali", "Modul shakli" bo'limlari)

## Qilinadigan ish

- Bazaga murojaat qilmaydigan yangi modul yaratish (masalan, `src/hr/event-workflow.ts`). U spec'dagi kirishni olib, amal belgilari, keyingi holat va effektlarni qaytaradi.
- `src/common/access.ts` dagi hodisa funksiyalarini (`canApproveEvent`, `canRejectEvent`, `canSeeEvent`, `eventScopeWhere`) shu modulga ko'chirish.
- `src/hr/events.service.ts` dagi barcha qoidalarni modul orqali ishlatish:
  - `updateEvent`, `submit`, `approve`, `reject`, `cancel`, `event`, fayl yo'llari, `events` ro'yxati va `pendingMine`
  - `FINAL`, `REJECTABLE` va `ORDER_EVENT_TYPES` tekshiruvi
- Ko'rish qoidasi (Q3): yaratuvchi hamma joyda ko'radi. Ro'yxat filtri `createdById` ni ham o'z ichiga oladi.
- Q13 (o'tkazib yuborish): bosqich uchun egadan boshqa tasdiqlovchi bormi, buni service bazadan hisoblaydi va modulga uzatadi. O'tkazilgan bosqich tarixga yoziladi. Agar tarix yozuvi uchun sxemada joy bo'lmasa, yangi maydon kerak bo'ladi.
- Unit testlar (Vitest) modul interfeysi orqali yoziladi:
  - tasdiqlovchi jadvalining har bir qatori
  - ega o'zini tasdiqlay olmaydi
  - yaratuvchi tasdiqlay oladi
  - qoralamani rad etib bo'lmaydi
  - kasallikni uzaytirish huquqi
  - CEO'ning o'z ta'tili (2-tasdiq o'tkaziladi)
  - bo'lim boshlig'ining o'z hodisasi (1-tasdiqni zaxira tasdiqlovchi beradi)
  - bekor qilish (Q14)
- `src/common/access.spec.ts` dagi hodisa testlarini yangi test fayliga ko'chirish.

## Tayyor bo'lganda

- `events.service.ts` da `canApproveEvent`, `canSeeEvent` yoki `a.can.approveL1` ga to'g'ridan-to'g'ri murojaat qolmaydi.
- Qoidalar faqat modulda bo'ladi.
- E2e testlarda faqat asosiy ssenariylar qoladi va ular muvaffaqiyatli o'tadi.

## Answer

- Modul: `src/hr/event-workflow.ts`, testlar: `src/hr/event-workflow.spec.ts`.
- O'tkazilgan bosqich: `Event.l1Skipped`, `Event.l2Skipped` (boolean). `approvedL2ById = null` belgisi ishlatilmadi, chunki tasdiqlovchi o'chirilsa ham `null` bo'lib qoladi.
- "Egasidan boshqa tasdiqlovchi bormi" — service faol rolli, ishlayotgan xodimlarni yuklab, modulning o'sha `fillsStage` qoidasi bilan tekshiradi.
- Yuborishda ham bosqichlar o'tkazilishi mumkin: hech kim bera olmaydigan 1-tasdiq ham o'tkaziladi.
