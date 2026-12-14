# Davomat asosi: ish vaqti, bayram kunlari, davomatni kiritish

Status: resolved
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

## Comments

**2026-12-14: bajarildi (faqat backend `hr-zanjir`; UI — 10-tiket).**

- **Qoidalar** sof funksiyalar sifatida `src/hr/attendance.ts` da, unit testlari bilan. 09-tiketdagi signal va tabel generatorlari ham shulardan foydalanadi.
  - `dayKind`: ish kuni, dam olish yoki bayram. Bayram dam olish kunidan ustun turadi.
  - `timing`: kechikish va erta ketish, faqat ish kunida hisoblanadi.
  - `coveringEvent`: kunni qoplaydigan hodisa. `active`, `report_due` va `closed` holatlari hisobga olinadi.
  - `monthDays`: oyning barcha kunlari.
- **Ish vaqti:** `WorkTime` modelida bitta yozuv. Yozuv bo'lmasa standart qiymatlar ishlatiladi: 09:00–18:00, shanba-yakshanba. Shuning uchun serverda seed shart emas.
  - `GET /hr/settings/work-time` — hamma uchun ochiq.
  - `PATCH /hr/settings/work-time` — `admin: 'all'`.
  - Dam olish kunlari `getUTCDay` raqamlari bilan saqlanadi (0 — yakshanba).
- **Bayram kunlari:** `Holiday` modelida sana takrorlanmaydi (takror — 409).
  - `GET /hr/holidays?year=` — hamma uchun ochiq.
  - `POST` va `DELETE /hr/holidays` — `admin: 'all'`.
- **`GET /hr/attendance?month=&employeeId=`** endi oy jadvalini qaytaradi:
  - `{ month, workTime, days: [{date, kind, holiday}], employees: [{id, fullName, days: [...]}] }`;
  - xodimning har bir kunida `checkIn`, `checkOut`, `lateMinutes`, `earlyMinutes`, `absent`, `eventType`, `code` va `flag` bor;
  - `code` hodisadan hisoblanadi va `EventTypeConfig.code` dan olinadi;
  - `Attendance.code` ustuni o'chirildi;
  - bo'shatilgan xodimlar jadvalga faqat shu oyda davomati bo'lsa kiradi, ishga qabul qilinmaganlar kirmaydi;
  - bo'lim doirasi qo'llanadi.
- **`PUT /hr/attendance`** — `{ records: [{employeeId, date, checkIn, checkOut, absent}] }`, ko'pi bilan 500 ta yozuv. Ruxsat: `timesheet: 'prepare' | 'all'`, bo'lim doirasi bilan.
  - Tekshiruvlar:
    - vaqt formati `HH:MM`;
    - kelmagan kunda vaqt bo'lmaydi;
    - ketish vaqti kelishdan keyin;
    - kelajakdagi kun yo'q;
    - bir kun ikki marta kiritilmaydi;
    - ishga qabul qilinmagan xodim yo'q.
  - Tabeli `closed`, `sent` yoki `confirmed` bo'lgan oy uchun 409.
  - Vaqtlarsiz va `absent=false` yozuv o'sha kun davomatini o'chiradi.
- **Yangi ustun:** `Attendance.earlyMinutes`.

**Ochiq:**
- Saqlangan `lateMinutes` va `earlyMinutes` kiritilgan paytdagi ish vaqtidan hisoblanadi. Ish vaqti keyin o'zgarsa, eski yozuvlar qayta hisoblanmaydi. Tabel generatori (09) ularni qayta hisoblashi mumkin.
- Hodisa bilan qoplangan kunga ham davomat kiritish mumkin; javobda `code` va vaqtlar birga keladi.
- Seed'dagi noyabr davomatining `lateMinutes` qiymatlari mock'dan olingan va kelish vaqtiga to'liq mos kelmaydi (Q30: demo ma'lumot).
