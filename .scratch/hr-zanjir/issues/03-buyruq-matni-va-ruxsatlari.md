# Buyruq matni (shablon) va buyruq amallari

Status: ready-for-agent
Blocked by: 01

Spec: `../spec.md` (Q21, Q22, Q7)

## Qilinadigan ish

- Migratsiya: `Order.text String?`.
- Buyruq yaratilganda (hodisadan, qo'lda `POST /hr/orders`, keyinroq ishga qabul va bo'shatishdan) server matnni tur bo'yicha shablondan tuzadi. Shablonlar kodda (`src/hr/order-templates.ts`); hozirgi frontenddagi `draftText` (`datagaze-business/src/pages/hr/orders/Page.tsx`) asos bo'ladi. Shablon hodisa sanalari, joyi, maqsadi, xodimning bo'limi va lavozimini oladi.
- `PATCH /hr/orders/:id` — matnni tahrirlash, faqat `draft`/`reviewed` holatida va `editOrder` bilan. `signed` yoki `cancelled` — 409.
- `GET /hr/orders` va `/:id` javobida `canReview`, `canEdit`, `canSign`, `canCancel` belgilari (hodisa amal belgilari kabi, frontendda qoida nusxasi bo'lmasin).
- Imzolangan buyruqni bekor qilish — `signOrder`; qoralamani bekor qilish — `editOrder`.
- PDF bu tiketga kirmaydi (Q22).
- `OrderType.salary` va uning shabloni qoladi, lekin maosh o'zgarishi uni avtomatik yaratmaydi (Q19). Kerak bo'lsa HR uni qo'lda `POST /hr/orders` bilan chiqaradi.

## Tayyor bo'lganda

- Yangi `order_pending` hodisa buyrug'ida `text` to'ldirilgan.
- Imzolangan buyruq matnini o'zgartirish — 409.
- Shablon funksiyasi uchun unit testlar (har bir tur).
