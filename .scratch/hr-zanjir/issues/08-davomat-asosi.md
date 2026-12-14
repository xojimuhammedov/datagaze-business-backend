# Davomat asosi: ish vaqti, bayram kunlari, davomatni kiritish

Status: ready-for-agent
Blocked by: 01

Spec: `../spec.md` (Q5, Q13, Q14, Q26)

## Qilinadigan ish

- Sozlama: kompaniya ish vaqti (boshlanish, tugash, dam olish kunlari). Standart 09:00–18:00, shanba-yakshanba. `GET/PATCH /hr/settings/work-time` (`admin: 'all'`).
- Bayram kunlari: model + `GET/POST/DELETE /hr/holidays` (`admin: 'all'`).
- Davomatni kiritish: `PUT /hr/attendance` — bir yoki bir nechta `{employeeId, date, checkIn, checkOut, absent}` (`timesheet: 'prepare' | 'all'`). `lateMinutes` va erta ketish server tomonda ish vaqtidan hisoblanadi.
- Hodisa bilan qoplangan kunlar: `GET /hr/attendance` javobida hodisa kodi (`code`) faol yoki yakunlangan hodisalardan hisoblanadi; HR uni qo'lda yozmaydi. Dam olish va bayram kunlari belgilanadi.
- Unit testlar: kechikish va erta ketish hisobi, hodisa kodi tanlovi.

## Tayyor bo'lganda

- HR bir kun uchun davomat kiritadi, 09:20 kelgan xodimda `lateMinutes = 20`.
- Ta'tildagi xodim kunlari `O` kodi bilan keladi.
