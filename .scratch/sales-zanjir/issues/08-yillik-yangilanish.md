# Yillik yangilanish (30% support)

Status: resolved
Blocked by: 07

Spec: `../spec.md` (Q14); TZ FR-27, 3-bo'lim (8 va 9-bosqich)

## Qilinadigan ish

- Cron (kuniga bir marta): `active` bitimning joriy shartnomasi tugashiga ≤ 14 kun qolsa — bitim `renewal`, keyingi yil shartnomasi qoralamasi (`draft`, `yearNo + 1`, `parentId`, summa = 1-yil summasining 30%, sanalar +1 yil) va bitta `support` to'lovi. Takroriy ishga tushirishda ikkinchi qoralama yaratilmaydi.
- `support` to'lovi tasdiqlansa: qoralama faollashadi (`draft = false`), bitim `active`, tarixga yoziladi.
- Sof funksiyalar va unit testlar (qoralama hisob-kitobi, takrorlanmaslik).
- Frontend: kartochkada yillar bo'yicha shartnomalar, qoralama belgisi.

## Tayyor bo'lganda

- 100 mln lik shartnoma tugashiga 14 kun qolganda 30 mln lik yangilanish qoralamasi paydo bo'ladi (TZ qabul mezoni); to'lov tasdiqlangach 2-yil faol.

## Comments

**2026-12-21 — bajarildi** (migratsiyasiz).

- **Sof funksiyalar** — `src/sales/renewal.ts`, unit testlari `renewal.spec.ts`:
  - Joriy shartnoma — qoralama bo'lmagan eng katta `yearNo`. 2-yil faollashgach u joriy bo'ladi, shuning uchun jarayon har yili takrorlanadi.
  - Yaratiladi, agar bitim `active` bo'lsa, joriy shartnoma tugashiga ≤ 14 kun qolgan bo'lsa va uning qoralamasi hali yo'q bo'lsa.
  - Pastki chegara yo'q: server ishlamagan kunlar o'tib ketgan bo'lsa ham qoralama yaratiladi.
  - Summa 1-yil (ildiz) summasining 30% i. 3-yilda ham 1-yildan olinadi, 2-yildan emas.
  - Raqam 1-yildan: `SH-2026/002-2`, `-3` (seed'dagi k8 kabi).
  - Sanalar: boshlanish — joriy tugash + 1 kun, tugash — +1 yil − 1 kun (29-fevral to'g'ri).
  - Support to'lovi: 30%, muddati — joriy shartnoma tugash kuni.
- **Cron** — `RenewalService`:
  - `20 0 * * *` Toshkent vaqti va ilova ishga tushganda.
  - Har bitim alohida tranzaksiyada. Bosqich `updateMany … where stage: 'active'` bilan o'zgaradi, shuning uchun parallel ishga tushirish ikkinchi qoralama yaratmaydi.
  - Bitimdagi xato qolganlarini to'xtatmaydi.
  - Tarixda `active → renewal` (tizim, izohda qoralama), audit yoziladi.
- **Tasdiq** (`confirmPayment`): `support` to'lovi qoralama shartnomada tasdiqlansa, `draft = false` bo'ladi, audit yoziladi. Bitim `renewal → active`, tarix izohi «N-yil faollashdi». `signedAt` bo'sh qoladi (alohida imzo yo'q).
- **Frontend** (bitim kartochkasi, "Shartnoma va to'lovlar"): qoralamada izoh (30%, support tasdig'idan keyin faollashadi), joriy yil belgisi.
- **Tekshirildi:**
  - e2e `test/sales-renewal.e2e-spec.ts`:
    - TZ qabul mezoni: 100 mln, 14 kun → 30 mln qoralama.
    - 15 kun qolganda yaratilmaydi; takroriy ishga tushirish ikkinchisini yaratmaydi.
    - «keldi» bilan hali qoralama, Finance tasdig'idan keyin 2-yil faol, tushum 130 mln.
    - 3-yil: 30 mln, `-3`.
  - Barcha e2e (20 fayl) va unit testlar o'tdi.
  - Brauzerda seed bitimi dl23: Nilufar «Pul keldi», Gulnora tasdiqladi → «Faol mijoz», 2-yil joriy.
- **Push qilinganda:** umumiy serverda birinchi ishga tushishdayoq shartnomasi 14 kun ichida tugaydigan faol bitimlar «Yangilanish»ga o'tadi va qoralama oladi. Lokal seed'da dl22: 90 mln → 27 mln.
- **Rejaga kirmagan (Q14):** support to'lanmasa nima bo'lishi (`churned`).
