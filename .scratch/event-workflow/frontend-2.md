# Hodisa workflow: backend tayyor — frontendda qolgan ishlar (`datagaze-business`)

Backend commit'lari: `6f528d8`…`c5f9ed7` (01–05-tiketlar). Oldingi ro'yxat (`frontend.md`) dagi 1–2-bo'limlar siz tomondan qilingan. Bu fayl — **qolgan** ishlar va backenddagi yangi narsalar.

Fayl yo'llari `datagaze-business/src/` ichidan.

> **Deploy tartibi:** 2-bo'lim (rol `sick` → `hr`) backend deploy bilan **bir vaqtda** chiqishi kerak. Qolganlari backend deploy qilingandan keyin istalgan vaqtda.

---

## 1. Tasdiqlovchi yorliqlari: "Rahbar" = CEO

Siz `frontend.md` dagi eski tavsiyani qo'llagansiz: `head: 'Rahbar'`, `ceo: 'CEO'`. Endi kelishilgani — **Rahbar = CEO** (glossariy):

`pages/hr/event-types/constants/event-type.constants.ts:10`

```ts
export const APPROVER_LABEL: Record<ApproverKind, string> = { head: "Bo'lim boshlig'i", hr: 'HR', ceo: 'Rahbar' }
```

Shunda hodisa turlari sahifasi va hodisa formasi "1-tasdiq: Bo'lim boshlig'i → 2-tasdiq: Rahbar" deb ko'rsatadi.

---

## 2. Rol: "Faqat kasallik" → "HR" — backend deploy bilan birga

Backend endi rolda `approveL1: 'sick'` ni **qabul qilmaydi** (rolni saqlashda 400). Migratsiya bazadagi qiymatlarni `'hr'` ga o'zgartirgan.

| Fayl | O'zgarish |
|---|---|
| `shared/mock/roles.ts:35` | `{ value: 'sick', label: 'Faqat kasallik' }` → `{ value: 'hr', label: 'HR' }` |
| `shared/mock/roles.ts:146` | HR mas'ul: `approveL1: 'sick'` → `approveL1: 'hr'` |

Yangi ma'no: **HR** ruxsati bor xodim 1-tasdig'i "HR" bo'lgan **har qanday** hodisa turini tasdiqlaydi (faqat kasallik emas).

Seed bu fayldan rollarni o'qiydi. Backend seed'i eski `'sick'` ni ham `'hr'` ga o'girib yozadi, shuning uchun tartib muhim emas — lekin frontend mock'i yangilanishi kerak.

---

## 3. Hodisa interfeysi: yangi maydonlar

`pages/hr/events/interfaces/event.interface.ts` (hozir 33–34-qatorlarda `canApprove`, `canReject`):

```ts
  // O'tkazib yuborilgan bosqich: egasidan boshqa hech kim bera olmagan (masalan, Rahbarning o'z ta'tilida 2-tasdiq)
  l1Skipped: boolean
  l2Skipped: boolean

  // Amal belgilari — server hisoblaydi (frontendda qoida nusxasi bo'lmasin)
  canEdit: boolean    // to'liq tahrirlash
  canSubmit: boolean  // qoralamani yuborish
  canCancel: boolean  // bekor qilish
  canExtend: boolean  // faqat tugash sanasini o'zgartirish (kasallik)
  canApprove: boolean
  canReject: boolean
```

Ro'yxat (`GET /hr/events`) va batafsil (`GET /hr/events/:id`) javoblarida, shuningdek create / update / submit / approve / reject / cancel javoblarida ham bor.

---

## 4. Tugmalarni belgilarga ulash

`pages/hr/events/components/EventDetailModal.tsx`:

| Qator | Hozir | Keyin |
|---|---|---|
| 153 (`ExtendEnd`) | `canEditEvent(e, user?.id ?? null) \|\| !canExtendEvent(e, meta(e.type), user?.id ?? null, can)` | `e.canEdit \|\| !e.canExtend` |
| 178 | `const own = isOwnEvent(e, me)` | o'chirish |
| 184 | `canCancelEvent(e, me, can.admin === 'all')` | `e.canCancel` |
| 185 | `canEditEvent(e, me)` | `e.canEdit` |
| 186 | `e.status === 'draft' && own` | `e.canSubmit` |

`ExtendEnd` va `Actions` ichida `useRole()` / `useEventTypeMap()` faqat shu tekshiruvlar uchun ishlatilgan bo'lsa, ularni ham olib tashlang.

`EventDecision.tsx` o'zgarmaydi (`e.canApprove`, `e.canReject`).

### Qoidalar nusxasini o'chirish

`pages/hr/events/helpers/event.helpers.ts` dan o'chiring: `isOwnEvent`, `canEditEvent`, `canExtendEvent`, `canCancelEvent`, `EventLike` turi va endi kerak bo'lmagan importlar (`RoleCan`, `EventTypeMetaInterface`, `FINAL_EVENT_STATUSES` — boshqa joyda ishlatilmasa).

Qoladi: `todayISO`, `day`, `approvedToast`, `showWarnings`, `eventDetail`, `fileSize`.

---

## 5. O'tkazib yuborilgan bosqichni ko'rsatish

`EventDetailModal` dagi tasdiqlar blokida (1-tasdiq / 2-tasdiq kim va qachon):

```tsx
{e.l2Skipped
  ? <span className="text-slate-500">2-tasdiq: o'tkazib yuborildi</span>
  : /* hozirgi approvedL2By / approvedL2At ko'rinishi */}
```

`l1Skipped` uchun ham xuddi shunday. Bosqich o'tkazilganda `approvedL2ById` / `approvedL2At` bo'sh (`null`) bo'ladi — "tasdiqlanmagan" deb ko'rsatmang.

`approvedToast` o'zgarmaydi: Rahbarning o'z ta'tilida 1-tasdiqdan keyin holat darhol `order_pending` — "Tasdiqlandi. Buyruq yaratildi" chiqadi.

---

## 6. Yangi xato: 409 "Holat boshqa so'rov bilan o'zgardi"

Ikki kishi bir vaqtda bitta hodisani tasdiqlasa / rad etsa / bekor qilsa (buyruq imzolash, hisobot, tabel ham), ikkinchisi **409** oladi:

> Holat boshqa so'rov bilan o'zgardi — sahifani yangilab, qayta urinib ko'ring

`lib/queryClient.ts` dagi umumiy `onError` xabarni toast qilib chiqaradi — bu yetarli. Ixtiyoriy: 409 da hodisa so'rovlarini qayta yuklash (`invalidateQueries` — `EVENT_MUTATION_KEYS`), shunda foydalanuvchi yangi holatni darhol ko'radi.

---

## 7. Ekranda o'zgargan xatti-harakat (kod shart emas, sinovda tekshiring)

| Qaror | Nima o'zgardi |
|---|---|
| Q1 | 1-tasdig'i "Bo'lim boshlig'i" bo'lgan turni HR mas'ul tasdiqlay olmaydi; 1-tasdig'i "HR" bo'lgan istalgan turni tasdiqlaydi. |
| Q3 | Yaratuvchi o'zi kiritgan hodisani **ro'yxatda** ham ko'radi (doirasidan tashqarida bo'lsa ham). |
| Q4 | Kasallikni uzaytirish tugmasi faqat egasi, yaratuvchi va shu hodisaga 1-tasdiq bera oladiganda. Boshqa bo'lim boshlig'ida yo'q. |
| Q8 | CEO va Admin har qanday 1-tasdiqni bera oladi. |
| Q11 | Bo'lim boshlig'i o'z xodimi uchun kiritgan hodisani o'zi tasdiqlay oladi. |
| Q12 | Qoralamada "Rad etish" tugmasi yo'q (server 400 qaytaradi). |
| Q13 | Rahbarning o'z ta'tili: 1-tasdiqdan keyin 2-tasdiq o'tkaziladi → darhol "buyruq kutilmoqda". |
| — | Hodisa holati `approved_l2` endi mavjud emas (siz olib tashlagansiz). |

---

## Tekshirish ro'yxati

- [ ] `tsc` / `npm run build` xatosiz; `event.helpers.ts` dagi o'chirilgan funksiyalarga murojaat qolmagan (`grep -rn "canEditEvent\|canExtendEvent\|canCancelEvent\|isOwnEvent" src`).
- [ ] Rol almashtirgich bilan:
  - [ ] Xodim: qoralamani tahrirlaydi, yuboradi, bekor qiladi; tasdiqlay olmaydi.
  - [ ] Bo'lim boshlig'i: o'z bo'limidagi ta'til/otgulni tasdiqlaydi; qoralamada "Rad etish" yo'q.
  - [ ] HR mas'ul: kasallikni tasdiqlaydi va uzaytiradi; ta'tilni tasdiqlay olmaydi.
  - [ ] CEO: o'z ta'tilini yuboradi → Admin 1-tasdiq beradi → "buyruq kutilmoqda", 2-tasdiq "o'tkazib yuborildi".
  - [ ] Admin: faol hodisani bekor qiladi.
- [ ] Rollar sahifasi: 1-bosqich tasdig'i variantlari "O'z bo'limi", "HR", "Barchasi"; HR mas'ul rolini saqlash 200.
- [ ] Hodisa turlari: "1-tasdiq: Bo'lim boshlig'i → 2-tasdiq: Rahbar".
