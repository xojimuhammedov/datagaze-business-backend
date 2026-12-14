# Hodisa workflow: frontendda qilinadigan o'zgarishlar (`datagaze-business`)

Spec: `spec.md`. Qarorlar Q1–Q16 deb raqamlangan.

> **Muhim:** backend o'zgarishlari (01–04-tiketlar) hali **yozilmagan**. Hozircha faqat reja va hujjatlar bor. Har bir bo'lim boshida qachon qilish mumkinligi yozilgan:
> - **Hozir**: xavfsiz, backendni kutmaydi.
> - **Backend bilan birga**: backend o'sha tiket bilan deploy qilinganda qilinadi.

Fayl yo'llari `datagaze-business/src/` ichidan berilgan.

---

## 1. `approved_l2` holatini olib tashlash (Q2): Hozir

Bu holat backendda hech qachon o'rnatilmaydi, shuning uchun uni hozir olib tashlash xavfsiz.

| Fayl | O'zgarish |
|---|---|
| `pages/hr/events/constants/event.constants.ts:19` | `approved_l2: { label: '2-tasdiq', color: 'teal' }` qatorini o'chirish |
| `pages/hr/events/constants/event.constants.ts:34` | `PENDING_STATUSES` dan `'approved_l2'` ni olib tashlash |
| `pages/hr/employees/interfaces/employee.interface.ts:9` | `EventStatus` turidan `'approved_l2'` ni olib tashlash |

So'ng `tsc` ni ishga tushiring. U `approved_l2` ni ishlatadigan boshqa joylarni ko'rsatadi.

---

## 2. 2-tasdiq faqat CEO yoki "Yo'q" (Q9): Hozir

Backend keyinchalik `l2Approver` uchun faqat `'ceo'` yoki `null` qabul qiladi.

| Fayl | O'zgarish |
|---|---|
| `pages/hr/event-types/components/EventTypesTab.tsx:162` | 2-tasdiq tanlovi `[{ value: NONE, label: "Yo'q" }, ...APPROVER_OPTIONS]` o'rniga `[{ value: NONE, label: "Yo'q" }, { value: 'ceo', label: APPROVER_LABEL.ceo }]` bo'ladi |
| `pages/hr/event-types/interfaces/event-type.interface.ts:13` | `l2Approver: 'ceo' \| null` (ixtiyoriy, turni toraytirish uchun) |

1-tasdiq tanlovi (`EventTypesTab.tsx:155`) o'zgarmaydi. U Bo'lim boshlig'i, HR va Rahbar bo'lib qoladi.

`event-type.constants.ts:10` dagi yorliqlar glossariyga mos bo'lishi kerak: **Rahbar** = CEO, **Bo'lim boshlig'i** = bo'lim boshlig'i:

```ts
export const APPROVER_LABEL: Record<ApproverKind, string> = { head: "Bo'lim boshlig'i", hr: 'HR', ceo: 'Rahbar' }
```

---

## 3. Rol: "Faqat kasallik" → "HR" (Q7): Backend bilan birga (02-tiket)

Backend migratsiyasi bazadagi `approveL1: 'sick'` ni `'hr'` ga o'zgartiradi. Frontend ham shu bilan bir vaqtda yangilanishi kerak, aks holda rol formasi eski qiymatni ko'rsatadi.

| Fayl | O'zgarish |
|---|---|
| `shared/mock/roles.ts:35` | `{ value: 'sick', label: 'Faqat kasallik' }` → `{ value: 'hr', label: 'HR' }` |
| `shared/mock/roles.ts:146` | HR mas'ul roli: `approveL1: 'sick'` → `approveL1: 'hr'` |

Seed rollarni shu fayldan o'qiydi. Shuning uchun bu o'zgarish backend seed'iga ham ta'sir qiladi.

Yangi ma'no: **HR** ruxsati bo'lgan xodim 1-tasdig'i "HR" bo'lgan **har qanday** hodisa turini tasdiqlaydi, faqat kasallikni emas.

---

## 4. To'liq amal belgilari va frontend qoidalarini o'chirish (Q16): Backend bilan birga (04-tiket)

04-tiketdan keyin backend har bir hodisa uchun (ro'yxat va batafsil) oltita belgini qaytaradi:

```ts
canEdit: boolean     // tahrirlash
canSubmit: boolean   // qoralamani yuborish
canCancel: boolean   // bekor qilish
canExtend: boolean   // kasallik: faqat tugash sanasini o'zgartirish
canApprove: boolean  // bor edi
canReject: boolean   // bor edi
```

### 4.1. Interfeys

`pages/hr/events/interfaces/event.interface.ts:33-34` ga to'rtta yangi maydonni qo'shing:

```ts
canEdit: boolean
canSubmit: boolean
canCancel: boolean
canExtend: boolean
canApprove: boolean
canReject: boolean
```

### 4.2. Tugmalarni belgilarga ulash

| Fayl | Hozir | Keyin |
|---|---|---|
| `pages/hr/events/components/EventDetailModal.tsx:184` | `canCancelEvent(e, me, can.admin === 'all')` | `e.canCancel` |
| `EventDetailModal.tsx:185` | `canEditEvent(e, me)` | `e.canEdit` |
| `EventDetailModal.tsx:186` | `e.status === 'draft' && own` | `e.canSubmit` |
| `EventDetailModal.tsx:153` (`ExtendEnd`) | `canEditEvent(...) \|\| !canExtendEvent(...)` | `e.canEdit \|\| !e.canExtend` |
| `EventDetailModal.tsx:178` | `const own = isOwnEvent(e, me)` | o'chirish |

`EventDecision.tsx` o'zgarmaydi. U allaqachon `e.canApprove` va `e.canReject` dan foydalanadi.

### 4.3. Qoidalar nusxasini o'chirish

`pages/hr/events/helpers/event.helpers.ts` faylidan quyidagilarni o'chiring:
- `isOwnEvent`
- `canEditEvent`
- `canExtendEvent`
- `canCancelEvent`
- `EventLike` turi

`approvedToast`, `showWarnings`, `day`, `todayISO`, `eventDetail` va `fileSize` qoladi.

Shunda `canExtendEvent` dagi xato ham yo'qoladi. U hozir `!!can.approveL1` ni tekshiradi, ya'ni boshqa bo'lim boshlig'i ham uzaytirish tugmasini ko'radi. Q4 bo'yicha bu noto'g'ri.

---

## 5. Foydalanuvchiga ko'rinadigan qoida o'zgarishlari: Backend bilan birga (03-tiket)

Bu o'zgarishlar uchun kod yozish shart emas, chunki belgilar serverdan keladi. Lekin ularni sinovda tekshirib ko'ring.

| Qaror | Ekranda nima o'zgaradi |
|---|---|
| Q1 | Turi "1-tasdiq: Bo'lim boshlig'i" bo'lgan hodisani HR mas'ul endi tasdiqlay olmaydi. Tasdiqlash tugmasi yo'qoladi. |
| Q3 | Yaratuvchi boshqa bo'limdagi xodim uchun kiritgan hodisani **ro'yxatda** ham ko'radi. |
| Q8 | CEO va Admin har qanday 1-tasdiqni bera oladi, masalan HR ta'tilda bo'lganda kasallikni. |
| Q11 | Bo'lim boshlig'i o'z xodimi uchun kiritgan hodisani o'zi tasdiqlay oladi. |
| Q12 | Qoralamada "Rad etish" tugmasi bo'lmaydi. |
| Q13 | CEO'ning o'z ta'tilida 2-tasdiq **o'tkazib yuboriladi**. 1-tasdiqdan keyin hodisa darhol "buyruq kutilmoqda" yoki "faol" holatiga o'tadi. |

### Q13: o'tkazib yuborilgan bosqichni ko'rsatish

03-tiket hodisa tarixiga "2-tasdiq o'tkazib yuborildi" yozuvini qo'shadi. Maydon nomi o'sha tiketda aniqlanadi. Shundan keyin `EventDetailModal` dagi tasdiqlar blokida quyidagini ko'rsatish kerak:

> 2-tasdiq: *o'tkazib yuborildi (egasi CEO)*

`approvedToast` (`event.helpers.ts`) o'zgarmaydi, chunki u holatga qarab ishlaydi.

---

## Tekshirish ro'yxati

- [ ] `npm run build` yoki `tsc`: xatosiz.
- [ ] Hodisalar ro'yxati va batafsil oynasi (har bir rol bilan, rol almashtirgich orqali):
  - [ ] Xodim (egasi): qoralamani tahrirlaydi, yuboradi, bekor qiladi.
  - [ ] Bo'lim boshlig'i: o'z bo'limidagi "Bo'lim boshlig'i" turidagi hodisani tasdiqlaydi, boshqa bo'limnikini tasdiqlay olmaydi.
  - [ ] HR mas'ul: kasallikni tasdiqlaydi, ta'tilni (1-tasdiq: Bo'lim boshlig'i) tasdiqlay olmaydi.
  - [ ] CEO: o'z ta'tilini yuboradi, 2-tasdiq o'tkazib yuboriladi.
  - [ ] Admin: faol hodisani bekor qiladi.
- [ ] Hodisa turlari sahifasida 2-tasdiq tanlovi faqat "Yo'q" va "CEO".
- [ ] Rollar sahifasida 1-bosqich tasdig'i variantlari "O'z bo'limi", "HR" va "Barchasi".
