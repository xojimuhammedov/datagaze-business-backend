# Hodisa tasdiqlovchisi: tur sozlamasi va rol birgalikda tekshiriladi, faqat egasi bera oladigan bosqich o'tkaziladi

Hodisani tasdiqlashda ikkala sozlama birgalikda tekshiriladi. Hodisa turi (`EventTypeConfig.l1Approver` / `l2Approver`) qaysi **Tasdiqlovchi turi** kerakligini aytadi. Rol (`can.approveL1`, `can.approveL2`) esa xodim qaysi turdagi tasdiqlovchi bo'la olishini aytadi. Ular quyidagicha bog'lanadi:

- Rahbar → `approveL1: dept` va hodisa egasi bilan bir bo'lim
- HR → `approveL1: hr`
- CEO → `approveL2`
- `approveL1: all` har qanday 1-tasdiqni bera oladi
- 2-tasdiq faqat CEO bo'ladi

Shunday qilinganiga sabab: admin hodisa turlari sahifasida "kim tasdiqlaydi" deb tanlagani haqiqatan ishlashi kerak, rol katalogi esa butunlay qayta yozilmasligi kerak.

Bosqichni hodisa egasidan boshqa hech kim bera olmasa (masalan, CEO'ning o'z ta'tilida 2-tasdiq), bu bosqich avtomatik o'tkaziladi va tarixda "o'tkazib yuborildi" deb yoziladi.

## Considered Options

- **Faqat rol hal qiladi.** Tur sozlamasi faqat ko'rsatish uchun qolardi. Rad etildi, chunki admin sozlamasi hech narsaga ta'sir qilmasdi. Kod aynan shunday edi va bu xato deb topildi.
- **Faqat tur sozlamasi hal qiladi.** Rollardagi `approveL1` / `approveL2` o'rniga "tasdiqlovchi turlari" ruxsati kiritilardi. Rad etildi, chunki rol katalogi va frontend to'liq qayta yozilishi kerak bo'lardi.
- **Egasi bera oladigan bosqich uchun Admin zaxira bo'ladi** yoki **hodisa qotib qoladi.** O'tkazib yuborish tanlandi, chunki CEO ustidan tasdiqlovchi yo'q, Admin esa biznes qarori qabul qilmaydi.
