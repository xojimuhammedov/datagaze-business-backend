# Buyruq matni (shablon) va buyruq amallari

Status: resolved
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

## Comments

**2026-12-14 — bajarildi (faqat backend; frontend 04-tiketda ulanadi).**

- **Shablon va belgilar.** `src/hr/order-templates.ts` ikki funksiyani beradi:
  - `orderText`: 8 ta tur uchun shablon.
  - `orderActions`: `canReview`, `canEdit`, `canSign` va `canCancel` belgilari. `cancelOrder` ham shu funksiya orqali tekshiriladi.
- **Bekor qilish qoidasi qat'iylashdi.** Qoralama yoki tekshirilgan buyruqni endi faqat `editOrder` bekor qiladi. Avval `signOrder` ham bekor qila olardi. CEO'da ikkala ruxsat bor, shuning uchun amalda hech kim imkoniyat yo'qotmaydi.
- **Eski buyruqlar.** `text` ustuni qo'shilishidan oldin yaratilgan buyruqlarda matn yo'q. `GET /hr/orders/:id` ularga shablondan matn tuzib qaytaradi, lekin bazaga saqlamaydi. Ro'yxat endpointi esa `text: null` qaytaradi.
- **Tekshiruv.** Shablon funksiyasi har bir tur bo'yicha unit testlar bilan qamrab olingan. e2e testlar: safar buyrug'ida matn to'ldirilgani, `PATCH` uchun 403/409, belgilar, imzolangan buyruqni bekor qilish.
