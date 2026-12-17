# Datagaze CRM

Kompaniyaning ichki CRM tizimi: HR (xodimlar, hodisalar, buyruqlar, rekrutment) va Sales (bitimlar, to'lovlar).

## Language

### Hodisalar

**Hodisa**:
Xodimning ish jadvalidan chetga chiqishi: ta'til, kasallik, xizmat safari, trening yoki otgul. Xodim hodisa uchun ariza yozadi, ya'ni hodisa yaratib, uni tasdiqlashga yuboradi.
_Avoid_: Ariza (alohida narsa sifatida), Event

**Hodisa egasi**:
**Hodisa** kim haqida bo'lsa, o'sha xodim. **Yaratuvchi** bilan bir xil bo'lishi shart emas.

**Yaratuvchi**:
**Hodisa**ni tizimga kiritgan xodim. U o'zi yaratgan hodisani doim ko'radi.

**1-tasdiq / 2-tasdiq**:
**Hodisa** o'tadigan tasdiqlash bosqichlari. 2-tasdiq faqat hodisa turi talab qilsa bo'ladi.
_Avoid_: L1/L2 approval

**Tasdiqlovchi**:
**Hodisa**ni joriy bosqichda tasdiqlash yoki rad etish huquqiga ega xodim. U **Hodisa egasi** bo'la olmaydi.

**Tasdiqlovchi turi**:
Hodisa turi har bir bosqich uchun talab qiladigan tasdiqlovchi toifasi: **Bo'lim boshlig'i** (**Hodisa egasi**ning), HR yoki **Rahbar**. 2-tasdiq faqat **Rahbar** bo'ladi.

**Rahbar**:
Kompaniya rahbari, ya'ni CEO.
_Avoid_: Rahbar so'zini bo'lim boshlig'i ma'nosida ishlatish

**Bo'lim boshlig'i**:
Bo'lim xodimlari ustidan mas'ul xodim.
_Avoid_: Boshliq, Rahbar

**Boshqaruv paneli**:
HR holatining umumiy ko'rsatkichlari sahifasi. Uni **Rahbar** ham, **Bo'lim boshlig'i** ham ko'radi.
_Avoid_: Rahbar paneli

**Zaxira tasdiqlovchi**:
Har qanday turdagi 1-tasdiqni bera oladigan **Tasdiqlovchi** (rolda "Barchasi").

**Hodisa hisoboti**:
Trening yoki xizmat safari tugagach **Hodisa egasi** topshiradigan hisobot. Qabul qilinsa hodisa yakunlanadi.
_Avoid_: Hisobot (yolg'iz, boshqa ma'nodagi hisobotlar bilan aralashadi)

**Buyruq**:
Tasdiqlangan **Hodisa**, ishga qabul yoki ishdan bo'shatish asosida chiqariladigan va **Rahbar** imzolaydigan rasmiy hujjat. Imzolanmaguncha kuchga kirmaydi. Hamma hodisa turlari ham buyruq talab qilmaydi.
_Avoid_: Order (o'zbekcha matnda)

### Xodimlar

**Ta'tilda**:
Xodimning ta'til yoki kasallik **Hodisa**si faol bo'lgan kunlardagi holati. U qo'lda qo'yilmaydi, hodisadan kelib chiqadi.
_Avoid_: on_leave (o'zbekcha matnda)

**Sinov muddati**:
**Ishga qabul**dan keyingi dastlabki davr. HR xodimni "Sinovdan o'tdi" deb belgilaguncha davom etadi; shu paytda maosh o'zgarsa, izoh yoziladi.

**Maosh o'zgarishi**:
Xodim maoshining yangi miqdori va sababi. **Buyruq** talab qilmaydi, maoshni o'zgartirish huquqi bor xodim qo'lda kiritadi.

**Qabul kutilmoqda**:
Ishga olingan, lekin ishga qabul **Buyruq**i hali imzolanmagan xodimning holati. Bunday xodim xodimlar soniga kirmaydi va tizimda amal bajarmaydi.

**Qabul bekor qilindi**:
Ishga qabul **Buyruq**i bekor qilingan xodimning yakuniy holati. Yozuv tarix uchun saqlanadi, lekin xodim hech qayerda hisobga olinmaydi.

**Cheklist**:
Ishga qabul yoki **Ishdan bo'shatish** paytida bajariladigan bandlar ro'yxati (onboarding / offboarding). Bo'shatish buyrug'i bekor qilinsa, cheklist ham bekor bo'ladi.

**Ishga qabul** / **Ishdan bo'shatish**:
Xodim holatining boshlanishi va tugashi. Ikkalasi ham faqat imzolangan **Buyruq** bilan kuchga kiradi.

### Rekrutment

**Vakansiya**:
Bo'limdagi lavozim uchun ochilgan bo'sh o'rin. **Bo'lim boshlig'i** so'raydi, tasdiqlangach ochiladi.

**Nomzod**:
Kompaniyaga ishga kirishga da'vogar shaxs. Bir nomzod bir nechta **Vakansiyaga ariza** bera oladi.

**Vakansiyaga ariza**:
**Nomzod**ning bitta **Vakansiya**ga topshirgan arizasi. Ball, suhbat va taklif shu arizaga yoziladi.
_Avoid_: Ariza (yolg'iz, rekrutment ma'nosida), Application

### Davomat

**Davomat**:
Xodimning har bir ish kuni bo'yicha kelib-ketish yozuvi. HR kiritadi, **Hodisa** bilan qoplangan kunlar esa hodisadan to'ldiriladi.

**Tabel**:
Bir oy uchun xodimlarning ishlagan va **Hodisa** kunlari jamlanmasi. **Davomat**dan tuziladi.

**Ish vaqti**:
Kompaniya bo'yicha yagona ish jadvali: kunlik boshlanish va tugash soati hamda dam olish kunlari. Kechikish va erta ketish shundan o'lchanadi.

**Bayram kuni**:
Ish jadvalida ish kuni bo'lsa ham ishlanmaydigan rasmiy dam olish kuni. **Tabel**dagi ish kunlariga kirmaydi.

**Signal**:
**Davomat** va **Hodisa**lardan avtomatik aniqlangan, e'tibor talab qiladigan holat: sababsiz kelmaslik, kechikish, erta ketish, hisobot muddati o'tgani yoki sinov muddati tugayotgani. Qo'lda yaratilmaydi, faqat yopiladi.

### Sales

**Bitim**:
Bitta **Tashkilot**ga bitta mahsulotni sotish jarayoni, lid'dan yillik yangilanishgacha. Bir tashkilot va mahsulot uchun bir vaqtda bitta ochiq bitim.
_Avoid_: Deal, Sdelka

**Tashkilot**:
Mijoz yoki potentsial mijoz bo'lgan yuridik shaxs, STIR bilan.

**Mas'ul**:
**Bitim**ni yurituvchi Sales xodimi. Bitimni faqat mas'ul (yoki admin) o'zgartiradi, mas'ulni **Sales rahbari** almashtiradi.

**Sales darajasi**:
Rolning Sales modulidagi ruxsatlar to'plami: Sales xodimi, **Sales rahbari**, Finance yoki Admin.

**Sales rahbari**:
Barcha bitimlarni ko'radigan, mas'ulni almashtiradigan va izoh qoldiradigan Sales darajasi. Ma'lumot kiritmaydi.
_Avoid_: Rahbar (u CEO ma'nosida)

**Test pilot**:
**Tashkilot**ga mahsulotni muddatli va cheklangan foydalanuvchilar bilan bepul berish. Natija — "Oladi" yoki "Olmaydi".

**To'lov rejasi**:
Shartnoma bo'yicha kutilgan to'lovlar: avans 30%, qoldiq 70%. Sales xodimi "keldi" deb belgilaydi, Finance tasdiqlaydi; faqat tasdiqlangani tushum.

**Yangilanish**:
Shartnomaning keyingi yili: 1-yil summasining 30% miqdoridagi support to'lovi. To'langach bitim yana **Faol mijoz**.

**Faol mijoz**:
Avansi tasdiqlangan **Bitim**. Bu bosqichga faqat tizim o'tkazadi.

**Sotuv paneli**:
Sales ko'rsatkichlari sahifasi (TZ'da "Rahbar paneli").
_Avoid_: Rahbar paneli
