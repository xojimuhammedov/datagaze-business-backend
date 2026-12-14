# `approved_l2` holatini olib tashlash

Status: ready-for-agent

Spec: `../spec.md` (Q2)

2-tasdiqdan keyin hodisa darhol `order_pending` yoki `active` holatiga o'tadi, shuning uchun `approved_l2` hech qachon saqlanmaydi.

## Qilinadigan ish

- `src/common/access.ts:95`: `approved_l2` tarmog'ini olib tashlash.
- `src/hr/events.service.ts:34`: `REJECTABLE` dan olib tashlash.
- `src/hr/hr.schemas.ts:128`: Zod `eventStatus` enum'idan olib tashlash.
- `src/common/access.spec.ts:53-55`: tegishli testni olib tashlash.
- Prisma `EventStatus` enum'idan olib tashlash uchun migratsiya. Avval bazada bu holatdagi qator yo'qligini tekshirish kerak.
- Frontend (`datagaze-business`): `event.constants.ts` dagi yorliq va `PENDING_STATUSES`, hamda `employee.interface.ts`. Bu alohida PR bo'ladi.

## Tayyor bo'lganda

`grep -rn approved_l2 src` hech narsa topmaydi, `npm test` va `npm run test:e2e` muvaffaqiyatli o'tadi.
