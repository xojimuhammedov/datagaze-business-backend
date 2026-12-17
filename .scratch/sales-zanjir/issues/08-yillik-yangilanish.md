# Yillik yangilanish (30% support)

Status: ready-for-agent
Blocked by: 07

Spec: `../spec.md` (Q14); TZ FR-27, 3-bo'lim (8 va 9-bosqich)

## Qilinadigan ish

- Cron (kuniga bir marta): `active` bitimning joriy shartnomasi tugashiga ≤ 14 kun qolsa — bitim `renewal`, keyingi yil shartnomasi qoralamasi (`draft`, `yearNo + 1`, `parentId`, summa = 1-yil summasining 30%, sanalar +1 yil) va bitta `support` to'lovi. Takroriy ishga tushirishda ikkinchi qoralama yaratilmaydi.
- `support` to'lovi tasdiqlansa: qoralama faollashadi (`draft = false`), bitim `active`, tarixga yoziladi.
- Sof funksiyalar va unit testlar (qoralama hisob-kitobi, takrorlanmaslik).
- Frontend: kartochkada yillar bo'yicha shartnomalar, qoralama belgisi.

## Tayyor bo'lganda

- 100 mln lik shartnoma tugashiga 14 kun qolganda 30 mln lik yangilanish qoralamasi paydo bo'ladi (TZ qabul mezoni); to'lov tasdiqlangach 2-yil faol.
