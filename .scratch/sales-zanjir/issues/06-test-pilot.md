# Test pilot, xarajatlar va ichki ClickUp vazifalari

Status: ready-for-agent
Blocked by: 05

Spec: `../spec.md` (Q9); TZ FR-16 … FR-20, FR-23

## Qilinadigan ish

- Backend: pilot holati cron bilan (`planned` → `active` boshlanish kuni); xarajatga chek fayli (02-tiketdagi yordamchi); `PATCH /clickup-tasks/:id` — holatni qo'lda o'zgartirish (Q9).
- Frontend: `pilots/Page.tsx` va bitim kartochkasidagi "Test pilot" tabi API'ga: ochish, uzaytirish (sabab), yopish (natija + xulosa), xarajat (toifa, chek), vazifa qo'shish va holati.

## Tayyor bo'lganda

- Pilot ochiladi, xarajat cheki bilan qo'shiladi, muddat uzaytiriladi, "Oladi" bilan yopilgach bitim Xarid yo'liga o'ta oladi; "Olmaydi" — faqat Rad etildi.
