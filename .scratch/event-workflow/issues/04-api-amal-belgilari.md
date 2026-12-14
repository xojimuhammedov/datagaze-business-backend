# API'dagi to'liq amal belgilari; frontenddagi qoidalar nusxasini o'chirish

Status: ready-for-agent
Blocked by: 03

Spec: `../spec.md` (Q16)

## Qilinadigan ish

- `events.service.ts` dagi `view()`: hozir faqat `canApprove` va `canReject` qaytadi. Unga `canEdit`, `canSubmit`, `canCancel` va `canExtend` ni qo'shish. Hammasi workflow modulidan olinadi.
- Swagger va Zod javob sxemasini yangilash.
- Frontend (`datagaze-business`): hodisa tugmalarini shu belgilarga qarab ko'rsatish va `shared/helpers/access.ts` dagi hodisa qoidalarini o'chirish. Bu alohida PR bo'ladi.

## Tayyor bo'lganda

- Hodisa ro'yxati va batafsil javobida oltita belgi bor.
- Frontendda hodisa ruxsatlarini hisoblaydigan kod qolmaydi.
