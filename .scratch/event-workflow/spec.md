# Hodisa workflow moduli

Status: ready-for-agent

## Muammo

**Hodisa** qoidalari besh joyga sochilgan: `src/hr/events.service.ts`, `src/common/access.ts`, `src/hr/settings.service.ts` (`ORDER_EVENT_TYPES`), `EventTypeConfig` jadvali va controller'lardagi tekshiruvlar. Bu qoidalar bir-biridan uzoqlashib ketgan:

- `l1Approver` / `l2Approver` sozlamasini hech kim o'qimaydi.
- `approved_l2` holati hech qachon o'rnatilmaydi, lekin kod va testlarda uchraydi.
- Ro'yxat va batafsil sahifa hodisani ko'rish huquqini turlicha tekshiradi.
- Kasallikni uzaytirish `canApproveEvent` dan farqli qoida bilan tekshiriladi.

Qoidalarni bazasiz test qilib bo'lmaydi.

## Qarorlar (grilling, 2026-12-14)

| # | Qaror |
|---|---|
| Q1 | Tasdiqlovchi tur sozlamasi va rol orqali **birgalikda** aniqlanadi (ADR-0001). |
| Q2 | `approved_l2` holati olib tashlanadi. |
| Q3 | **Yaratuvchi** o'zi yaratgan hodisani hamma joyda ko'radi: ro'yxatda, batafsil sahifada va fayllarda. |
| Q4 | Kasallikni uzaytirishni **Hodisa egasi** (va Q10 bo'yicha yaratuvchi) hamda shu hodisaga 1-tasdiq bera oladigan kishi qila oladi. |
| Q5 | Qoidalar bazasiz, sof modulga yig'iladi. Testlar shu modulning interfeysi orqali yoziladi. |
| Q7 | Roldagi `approveL1: 'sick'` → `'hr'`. Bunday rol 1-tasdig'i HR bo'lgan har qanday turni tasdiqlaydi. |
| Q8 | `approveL1: 'all'` (**Zaxira tasdiqlovchi**) har qanday turdagi 1-tasdiqni bera oladi. |
| Q9 | 2-tasdiq faqat CEO yoki yo'q bo'ladi. 1-tasdiq turi "CEO" bo'lsa, uni `approveL2` egalari beradi. |
| Q10 | Tahrirlash, yuborish, bekor qilish va uzaytirishda yaratuvchi hodisa egasi bilan bir xil huquqqa ega. |
| Q11 | Yaratuvchi, agar tasdiqlovchi bo'lsa, o'zi yaratgan hodisani tasdiqlay oladi. Faqat hodisa egasi o'z hodisasini tasdiqlay olmaydi. |
| Q12 | Qoralamani rad etib bo'lmaydi. Rad etish faqat `submitted` va `approved_l1` holatlarida ishlaydi. |
| Q13 | Hodisa egasidan boshqa hech kim bera olmaydigan bosqich avtomatik o'tkaziladi va tarixda yoziladi (ADR-0001). |
| Q14 | `draft` va `submitted` dan keyin hodisani faqat Admin bekor qiladi. Bu o'zgarmaydi. |
| Q15 | Buyruq raqami va atomar holat o'tishlari alohida ishda qilinadi (05-tiket). |
| Q16 | API to'liq amal belgilarini qaytaradi. Frontenddagi hodisa qoidalari nusxasi o'chiriladi. |

## Tasdiqlovchi jadvali

| Bosqich turi | Kim beradi |
|---|---|
| Bo'lim boshlig'i (`head`) | `approveL1: 'dept'` va hodisa egasi bilan bir bo'lim, yoki `approveL1: 'all'` |
| HR (`hr`) | `approveL1: 'hr'` yoki `'all'` |
| Rahbar / CEO (`ceo`, 1-tasdiqda) | `approveL2: true` yoki `approveL1: 'all'` |
| Rahbar / CEO (`ceo`, 2-tasdiqda) | `approveL2: true` |

Hamma holatda hodisa egasi o'z hodisasini tasdiqlay olmaydi.

## Modul shakli

Modul bazaga murojaat qilmaydi. Kirish va chiqishi:

- **Kirish:**
  - hodisa: holat, tur, egasi, egasining bo'limi, yaratuvchi
  - actor: `ActorAccess`
  - tur sozlamasi
  - har bir bosqich uchun "egadan boshqa tasdiqlovchi bormi" belgisi. Bu Q13 uchun kerak; belgini bazadan service hisoblab beradi.
- **Chiqish:**
  - amal belgilari: `canSee`, `canEdit`, `canSubmit`, `canCancel`, `canExtend`, `canApprove`, `canReject`
  - har bir amal uchun keyingi holat va effektlar: buyruq yaratish, ta'til qoldig'ini o'zgartirish, hisobot muddati, o'tkazib yuborilgan bosqich yozuvi
  - ro'yxat uchun ko'rish filtri, `canSee` bilan bir xil qoida

`events.service.ts` hodisani yuklaydi, modulni chaqiradi va natijani saqlaydi. `access.ts` dagi hodisa funksiyalari shu modulga ko'chadi.

## Tiketlar

1. `issues/01-approved-l2-ni-olib-tashlash.md`
2. `issues/02-hr-tasdiqlovchi-va-ceo-2-tasdiq.md`
3. `issues/03-hodisa-workflow-moduli.md` (blocked by 01, 02)
4. `issues/04-api-amal-belgilari.md` (blocked by 03)
5. `issues/05-buyruq-raqami-va-atomar-otishlar.md`
