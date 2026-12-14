# Frontend: Buyruqlar va Bugungi ishlar API'ga

Status: ready-for-agent
Blocked by: 02, 03

Spec: `../spec.md` (Q17, Q18, Q21)

Repo: `datagaze-business`. Feature papka va hook tuzilishi — mavjud `pages/hr/events/` uslubida (bitta API metodi — bitta React Query hook).

## Qilinadigan ish

- `pages/hr/orders/`: `useGetOrders`, `useGetOrder`, `useUpdateOrder` (matn), `useReviewOrder`, `useSignOrder`, `useCancelOrder`. Kalitlarda actor bo'ladi (`EVENT_KEYS` kabi).
- `orders/Page.tsx`: mock `orders`, `events`, `draftText` o'rniga API. Tugmalar server belgilari (`canSign` va h.k.) bo'yicha. Imzolash `events` keshini ham yangilaydi (hodisa `active` bo'ladi).
- `today/Page.tsx` va `useLiveApprovals`: faqat `GET /hr/approvals`. `approvalsFor` va `pendingApprovals` (mock) ishlatilmaydi. Menyudagi son (`BaseLayout`) ham shundan. Hodisa qatorida `EventDecision` qoladi.
- Hodisa oynasida buyruq raqami bosilganda buyruq oynasi ochiladi.
- Atamalar (Q18): "Rahbar paneli" → "Boshqaruv paneli" (`BaseLayout`, `dashboard/Page.tsx`, `shared/mock/roles.ts` dagi `HR_PAGES`); "Boshliq" → "Bo'lim boshlig'i".

## Tayyor bo'lganda

- Rol almashtirgich bilan: xodim ta'til yaratadi → Bo'lim boshlig'i tasdiqlaydi → CEO 2-tasdiq beradi → HR buyruqni "tekshirildi" qiladi → CEO imzolaydi → hodisa "Faol".
- HR mas'ulda "Imzolash" tugmasi yo'q.
- `grep -rn "approvalsFor\|pendingApprovals" src` — faqat 11-tiketda o'chiriladigan joylar qoladi yoki hech narsa.
- `npm run build` xatosiz.
