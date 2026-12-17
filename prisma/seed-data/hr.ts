// HR demo ma'lumotlari — `npm run db:seed` manbasi (prisma/seed.ts). Barcha ID'lar o'zaro bog'langan; xodim ID'lari (e1…)
// seed paytida UUID'ga almashadi. Sales mock'lari (datagaze-business: src/shared/mock/sales.ts) xodimlarga shu ID'lar bilan ishora qiladi.

export const departments = [
  { id: 'd1', name: 'Rahbariyat', headId: 'e1' },
  { id: 'd2', name: 'Sotuv', headId: 'e2' },
  { id: 'd3', name: 'Dasturlash', headId: 'e3' },
  { id: 'd4', name: 'Texnik yordam', headId: 'e6' },
  { id: 'd5', name: 'Moliya', headId: 'e9' },
  { id: 'd6', name: 'Marketing', headId: 'e11' },
];

export const positions = [
  { id: 'p1', name: 'Bosh direktor', departmentId: 'd1' },
  { id: 'p2', name: 'Sotuv bo\'limi boshlig\'i', departmentId: 'd2' },
  { id: 'p3', name: 'Sotuv menejeri', departmentId: 'd2' },
  { id: 'p4', name: 'Team lead', departmentId: 'd3' },
  { id: 'p5', name: 'Backend dasturchi', departmentId: 'd3' },
  { id: 'p6', name: 'Frontend dasturchi', departmentId: 'd3' },
  { id: 'p7', name: 'Tex support muhandisi', departmentId: 'd4' },
  { id: 'p8', name: 'Bosh buxgalter', departmentId: 'd5' },
  { id: 'p9', name: 'HR mas\'ul', departmentId: 'd1' },
  { id: 'p10', name: 'Marketolog', departmentId: 'd6' },
  { id: 'p11', name: 'QA muhandis', departmentId: 'd3' },
];

export const employees = [
  { id: 'e1', fullName: 'Aziz Karimov', departmentId: 'd1', positionId: 'p1', managerId: null, hiredAt: '2019-03-01', probationEnd: null, status: 'active', leaveBalance: 18, phone: '+998 90 111 22 33', email: 'aziz@datagaze.uz', birthDate: '1985-06-12', salary: 45000000 },
  { id: 'e2', fullName: 'Dilshod Rahimov', departmentId: 'd2', positionId: 'p2', managerId: 'e1', hiredAt: '2020-07-15', probationEnd: null, status: 'active', leaveBalance: 12, phone: '+998 91 222 33 44', email: 'dilshod@datagaze.uz', birthDate: '1988-02-03', salary: 22000000 },
  { id: 'e3', fullName: 'Sardor Tursunov', departmentId: 'd3', positionId: 'p4', managerId: 'e1', hiredAt: '2020-01-10', probationEnd: null, status: 'on_leave', leaveBalance: 4, phone: '+998 93 333 44 55', email: 'sardor@datagaze.uz', birthDate: '1990-11-21', salary: 28000000 },
  { id: 'e4', fullName: 'Malika Yusupova', departmentId: 'd3', positionId: 'p5', managerId: 'e3', hiredAt: '2022-04-04', probationEnd: null, status: 'active', leaveBalance: 15, phone: '+998 94 444 55 66', email: 'malika@datagaze.uz', birthDate: '1995-08-30', salary: 18000000 },
  { id: 'e5', fullName: 'Jasur Abdullayev', departmentId: 'd3', positionId: 'p6', managerId: 'e3', hiredAt: '2026-10-01', probationEnd: '2026-12-09', status: 'probation', leaveBalance: 21, phone: '+998 95 555 66 77', email: 'jasur@datagaze.uz', birthDate: '1999-01-17', salary: 12000000 },
  { id: 'e6', fullName: 'Bekzod Nazarov', departmentId: 'd4', positionId: 'p7', managerId: 'e1', hiredAt: '2021-09-20', probationEnd: null, status: 'active', leaveBalance: 9, phone: '+998 97 666 77 88', email: 'bekzod@datagaze.uz', birthDate: '1993-04-05', salary: 14000000 },
  { id: 'e7', fullName: 'Nilufar Qodirova', departmentId: 'd2', positionId: 'p3', managerId: 'e2', hiredAt: '2023-02-13', probationEnd: null, status: 'active', leaveBalance: 21, phone: '+998 98 777 88 99', email: 'nilufar@datagaze.uz', birthDate: '1997-09-09', salary: 11000000 },
  { id: 'e8', fullName: 'Otabek Ergashev', departmentId: 'd2', positionId: 'p3', managerId: 'e2', hiredAt: '2024-05-06', probationEnd: null, status: 'active', leaveBalance: 16, phone: '+998 99 888 99 00', email: 'otabek@datagaze.uz', birthDate: '1996-12-01', salary: 11500000 },
  { id: 'e9', fullName: 'Gulnora Saidova', departmentId: 'd5', positionId: 'p8', managerId: 'e1', hiredAt: '2021-01-18', probationEnd: null, status: 'active', leaveBalance: 7, phone: '+998 90 999 00 11', email: 'gulnora@datagaze.uz', birthDate: '1987-07-14', salary: 20000000 },
  { id: 'e10', fullName: 'Shahzoda Ismoilova', departmentId: 'd1', positionId: 'p9', managerId: 'e1', hiredAt: '2023-08-01', probationEnd: null, status: 'active', leaveBalance: 11, phone: '+998 91 000 11 22', email: 'hr@datagaze.uz', birthDate: '1994-03-25', salary: 13000000 },
  { id: 'e11', fullName: 'Kamola Hasanova', departmentId: 'd6', positionId: 'p10', managerId: 'e1', hiredAt: '2024-11-11', probationEnd: null, status: 'active', leaveBalance: 19, phone: '+998 93 121 21 21', email: 'kamola@datagaze.uz', birthDate: '1998-05-19', salary: 12500000 },
  { id: 'e12', fullName: 'Rustam Mirzayev', departmentId: 'd4', positionId: 'p7', managerId: 'e6', hiredAt: '2025-03-03', probationEnd: null, status: 'active', leaveBalance: 20, phone: '+998 94 232 32 32', email: 'rustam@datagaze.uz', birthDate: '1997-10-02', salary: 12000000 },
  { id: 'e13', fullName: 'Feruza Aliyeva', departmentId: 'd3', positionId: 'p11', managerId: 'e3', hiredAt: '2022-06-20', probationEnd: null, status: 'dismissed', dismissedAt: '2026-11-29', leaveBalance: 0, phone: '+998 95 343 43 43', email: 'feruza@datagaze.uz', birthDate: '1996-02-28', salary: 13500000 },
];

export const salaryHistory = {
  e4: [
    { date: '2022-04-04', amount: 9000000, reason: 'hire', order: 'K-2022/031' },
    { date: '2022-07-04', amount: 11000000, reason: 'probation_end', order: 'K-2022/052' },
    { date: '2024-01-01', amount: 15000000, reason: 'raise', order: 'K-2024/003' },
    { date: '2026-01-01', amount: 18000000, reason: 'raise', order: 'K-2026/002' },
  ],
};

export const sources = [
  { id: 's1', name: 'hh.uz' },
  { id: 's2', name: 'LinkedIn' },
  { id: 's3', name: 'Telegram: @itjobs_uz' },
  { id: 's4', name: 'Telegram: @ishbor' },
  { id: 's5', name: 'Tanish orqali' },
  { id: 's6', name: 'Email' },
];

export const vacancies = [
  { id: 'v1', title: 'Senior Backend dasturchi (Go)', departmentId: 'd3', positionId: 'p5', status: 'open', openedAt: '2026-11-04', threshold: 70, salaryMin: 20000000, salaryMax: 30000000, requestedBy: 'e3', mustHave: ['Go 3+ yil', 'PostgreSQL', 'REST API', 'Docker'], niceToHave: ['Kafka', 'Kubernetes', 'gRPC'], experience: 3, lang: 'O\'zbek, Rus', postText: 'Datagaze jamoasiga kiberxavfsizlik mahsulotlari ustida ishlash uchun Senior Go dasturchi kerak. Mikroservis arxitektura, yuqori yuklama...' },
  { id: 'v2', title: 'Sotuv menejeri (B2B)', departmentId: 'd2', positionId: 'p3', status: 'open', openedAt: '2026-11-18', threshold: 70, salaryMin: 8000000, salaryMax: 14000000, requestedBy: 'e2', mustHave: ['B2B sotuv 2+ yil', 'Rus tili', 'CRM bilan ishlash'], niceToHave: ['IT mahsulot sotish', 'Ingliz tili'], experience: 2, lang: 'O\'zbek, Rus', postText: 'Korporativ mijozlarga kiberxavfsizlik yechimlarini sotish bo\'yicha menejer qidirilmoqda...' },
  { id: 'v3', title: 'Tex support muhandisi (L2)', departmentId: 'd4', positionId: 'p7', status: 'open', openedAt: '2026-11-25', threshold: 65, salaryMin: 9000000, salaryMax: 13000000, requestedBy: 'e6', mustHave: ['Linux', 'Tarmoq asoslari', 'Windows Server'], niceToHave: ['SIEM', 'Python skript'], experience: 1, lang: 'O\'zbek, Rus', postText: 'Mijozlarga texnik yordam, mahsulotlarni o\'rnatish va sozlash...' },
  { id: 'v4', title: 'QA muhandis', departmentId: 'd3', positionId: 'p11', status: 'requested', openedAt: null, threshold: 70, salaryMin: 10000000, salaryMax: 15000000, requestedBy: 'e3', mustHave: ['Manual testlash', 'API test (Postman)'], niceToHave: ['Avtotest (Playwright)'], experience: 1, lang: 'O\'zbek', postText: 'Feruza Aliyeva ketgani sababli QA o\'rni bo\'shadi...', reason: 'Xodim ketgani o\'rniga' },
  { id: 'v5', title: 'Marketolog (SMM)', departmentId: 'd6', positionId: 'p10', status: 'paused', openedAt: '2026-09-10', threshold: 70, salaryMin: 7000000, salaryMax: 10000000, requestedBy: 'e11', mustHave: ['SMM 2+ yil', 'Kontent reja'], niceToHave: ['Target reklama'], experience: 2, lang: 'O\'zbek', postText: '...' },
  { id: 'v6', title: 'Frontend dasturchi (React)', departmentId: 'd3', positionId: 'p6', status: 'closed', openedAt: '2026-08-01', closedAt: '2026-09-25', threshold: 70, salaryMin: 10000000, salaryMax: 16000000, requestedBy: 'e3', mustHave: ['React', 'TypeScript'], niceToHave: ['Next.js'], experience: 2, lang: 'O\'zbek', postText: '...' },
];

export const candidates = [
  { id: 'c1', fullName: 'Javohir Toshmatov', phone: '+998 90 123 45 67', email: 'javohir.t@gmail.com', telegram: '@javohir_dev', city: 'Toshkent', experience: 5, skills: ['Go', 'PostgreSQL', 'Docker', 'Kafka', 'gRPC'], languages: 'O\'zbek, Rus, Ingliz (B2)', lastCompany: 'Uzum Market', expectedSalary: 27000000, isReserve: false, resumeFile: 'Javohir_Toshmatov_CV.pdf' },
  { id: 'c2', fullName: 'Madina Rasulova', phone: '+998 91 234 56 78', email: 'madina.r@mail.ru', telegram: '@madina_r', city: 'Toshkent', experience: 4, skills: ['Go', 'MySQL', 'REST', 'Docker'], languages: 'O\'zbek, Rus', lastCompany: 'Payme', expectedSalary: 24000000, isReserve: false, resumeFile: 'Madina_CV.pdf' },
  { id: 'c3', fullName: 'Ulug\'bek Hamidov', phone: '+998 93 345 67 89', email: 'ulugbek.h@gmail.com', telegram: '@ulugbekh', city: 'Samarqand', experience: 2, skills: ['Go', 'Python', 'PostgreSQL'], languages: 'O\'zbek, Ingliz', lastCompany: 'EPAM', expectedSalary: 18000000, isReserve: false, resumeFile: 'Ulugbek_Hamidov.docx' },
  { id: 'c4', fullName: 'Timur Sadikov', phone: '+998 94 456 78 90', email: 'timur.s@gmail.com', telegram: '@timur_s', city: 'Toshkent', experience: 6, skills: ['Java', 'Spring', 'PostgreSQL', 'Kubernetes'], languages: 'Rus, Ingliz', lastCompany: 'Kapitalbank', expectedSalary: 32000000, isReserve: false, resumeFile: 'Timur_Sadikov_CV.pdf' },
  { id: 'c5', fullName: 'Sevara Mahmudova', phone: '+998 95 567 89 01', email: 'sevara.m@gmail.com', telegram: '@sevara_sales', city: 'Toshkent', experience: 3, skills: ['B2B sotuv', 'amoCRM', 'Muzokaralar'], languages: 'O\'zbek, Rus, Ingliz', lastCompany: 'Beeline Business', expectedSalary: 12000000, isReserve: false, resumeFile: 'Sevara_CV.pdf' },
  { id: 'c6', fullName: 'Akmal Jo\'rayev', phone: '+998 97 678 90 12', email: 'akmal.j@mail.ru', telegram: '@akmal_j', city: 'Toshkent', experience: 1, skills: ['Chakana savdo', 'Excel'], languages: 'O\'zbek', lastCompany: 'Korzinka', expectedSalary: 7000000, isReserve: false, resumeFile: 'Akmal.pdf' },
  { id: 'c7', fullName: 'Shoxrux Olimov', phone: '+998 98 789 01 23', email: 'shoxrux.o@gmail.com', telegram: '@shoxrux_sys', city: 'Toshkent', experience: 2, skills: ['Linux', 'Windows Server', 'Tarmoq', 'Bash'], languages: 'O\'zbek, Rus', lastCompany: 'Uztelecom', expectedSalary: 11000000, isReserve: false, resumeFile: 'Shoxrux_Olimov.pdf' },
  { id: 'c8', fullName: 'Laylo Azimova', phone: '+998 99 890 12 34', email: 'laylo.a@gmail.com', telegram: '@laylo_a', city: 'Buxoro', experience: 3, skills: ['B2B sotuv', 'IT mahsulot', 'Bitrix24'], languages: 'O\'zbek, Rus', lastCompany: 'Softline', expectedSalary: 13000000, isReserve: false, resumeFile: 'Laylo_CV.pdf' },
  { id: 'c9', fullName: 'Nodir Xolmatov', phone: '+998 90 901 23 45', email: 'nodir.x@gmail.com', telegram: '@nodir_qa', city: 'Toshkent', experience: 3, skills: ['Manual QA', 'Postman', 'Playwright', 'SQL'], languages: 'O\'zbek, Rus', lastCompany: 'Click', expectedSalary: 13000000, isReserve: true, resumeFile: 'Nodir_QA.pdf' },
  { id: 'c10', fullName: 'Dilnoza Karimova', phone: '+998 91 012 34 56', email: 'dilnoza.k@gmail.com', telegram: '@dilnoza_front', city: 'Toshkent', experience: 2, skills: ['React', 'TypeScript', 'Next.js'], languages: 'O\'zbek, Ingliz', lastCompany: 'Freelance', expectedSalary: 14000000, isReserve: true, resumeFile: 'Dilnoza_React.pdf' },
  { id: 'c11', fullName: 'Bobur Sharipov', phone: '+998 93 135 79 24', email: 'bobur.s@gmail.com', telegram: '@bobur_net', city: 'Namangan', experience: 1, skills: ['Tarmoq', 'Cisco', 'Linux'], languages: 'O\'zbek', lastCompany: 'IT Park rezidenti', expectedSalary: 9000000, isReserve: false, resumeFile: 'Bobur.pdf' },
  { id: 'c12', fullName: 'Zarina Usmonova', phone: '+998 94 246 80 13', email: 'zarina.u@gmail.com', telegram: '@zarina_smm', city: 'Toshkent', experience: 2, skills: ['SMM', 'Kontent', 'Canva', 'Target'], languages: 'O\'zbek, Rus', lastCompany: 'Agentlik', expectedSalary: 8500000, isReserve: true, resumeFile: 'Zarina_SMM.pdf' },
  { id: 'c13', fullName: 'Eldor Qosimov', phone: '+998 95 357 91 46', email: 'eldor.q@gmail.com', telegram: '@eldorq', city: 'Toshkent', experience: 0, skills: ['Go (kurs)', 'Git'], languages: 'O\'zbek', lastCompany: '—', expectedSalary: 6000000, isReserve: false, resumeFile: 'Eldor.pdf' },
];

export const applications = [
  { id: 'a1', candidateId: 'c1', vacancyId: 'v1', sourceId: 's1', status: 'interview', score: 92, summary: 'Go bo\'yicha 5 yil, Kafka va gRPC bilan ishlagan. Yuqori yuklamali tizim tajribasi bor.', matched: ['Go 3+ yil', 'PostgreSQL', 'Docker', 'Kafka', 'gRPC'], missing: ['Kubernetes'], createdAt: '2026-11-20' },
  { id: 'a2', candidateId: 'c2', vacancyId: 'v1', sourceId: 's3', status: 'shortlisted', score: 81, summary: 'Go 4 yil, fintech tajriba. PostgreSQL o\'rniga asosan MySQL ishlatgan.', matched: ['Go 3+ yil', 'REST API', 'Docker'], missing: ['PostgreSQL', 'Kafka'], createdAt: '2026-11-28' },
  { id: 'a3', candidateId: 'c3', vacancyId: 'v1', sourceId: 's2', status: 'scored', score: 64, summary: 'Go bo\'yicha 2 yil, talab 3 yil. Python tajribasi kuchli.', matched: ['PostgreSQL', 'Go'], missing: ['Go 3+ yil', 'Docker'], createdAt: '2026-12-01' },
  { id: 'a4', candidateId: 'c4', vacancyId: 'v1', sourceId: 's1', status: 'offer', score: 74, summary: 'Java dasturchi, 6 yil. Go tajribasi yo\'q, lekin arxitektura kuchli.', matched: ['PostgreSQL', 'REST API', 'Docker'], missing: ['Go 3+ yil'], createdAt: '2026-11-10' },
  { id: 'a5', candidateId: 'c13', vacancyId: 'v1', sourceId: 's4', status: 'reserve', score: 28, summary: 'Faqat kurs tajribasi. Junior pozitsiyaga mos bo\'lishi mumkin.', matched: [], missing: ['Go 3+ yil', 'PostgreSQL', 'Docker'], createdAt: '2026-11-15', rejectReason: 'Tajriba yetarli emas' },
  { id: 'a6', candidateId: 'c5', vacancyId: 'v2', sourceId: 's2', status: 'interview', score: 88, summary: 'B2B sotuv 3 yil, telekom sohasida. Rus va ingliz tillari yaxshi.', matched: ['B2B sotuv 2+ yil', 'Rus tili', 'CRM bilan ishlash'], missing: ['IT mahsulot sotish'], createdAt: '2026-11-22' },
  { id: 'a7', candidateId: 'c8', vacancyId: 'v2', sourceId: 's1', status: 'shortlisted', score: 85, summary: 'IT mahsulot sotish 3 yil (Softline). Buxorodan ko\'chib kelishga tayyor.', matched: ['B2B sotuv 2+ yil', 'IT mahsulot sotish', 'CRM bilan ishlash'], missing: [], createdAt: '2026-12-01' },
  { id: 'a8', candidateId: 'c6', vacancyId: 'v2', sourceId: 's4', status: 'scored', score: 41, summary: 'Chakana savdo tajribasi, B2B yo\'q.', matched: [], missing: ['B2B sotuv 2+ yil', 'Rus tili'], createdAt: '2026-12-02' },
  { id: 'a9', candidateId: 'c7', vacancyId: 'v3', sourceId: 's3', status: 'shortlisted', score: 79, summary: 'Linux va Windows Server 2 yil, Uztelecom NOC.', matched: ['Linux', 'Tarmoq asoslari', 'Windows Server'], missing: ['SIEM'], createdAt: '2026-11-27' },
  { id: 'a10', candidateId: 'c11', vacancyId: 'v3', sourceId: 's4', status: 'new', score: null, summary: null, matched: [], missing: [], createdAt: '2026-12-02' },
  { id: 'a11', candidateId: 'c10', vacancyId: 'v6', sourceId: 's1', status: 'reserve', score: 76, summary: 'React/TS 2 yil. Vakansiya yopilgan, rezervga olindi.', matched: ['React', 'TypeScript'], missing: [], createdAt: '2026-08-20', rejectReason: 'Boshqa' },
  { id: 'a12', candidateId: 'c12', vacancyId: 'v5', sourceId: 's3', status: 'reserve', score: 72, summary: 'SMM 2 yil, agentlik tajribasi.', matched: ['SMM 2+ yil', 'Kontent reja'], missing: [], createdAt: '2026-09-15', rejectReason: 'Nomzod voz kechdi' },
  { id: 'a13', candidateId: 'c9', vacancyId: 'v6', sourceId: 's5', status: 'reserve', score: 58, summary: 'QA muhandis, frontend uchun mos emas.', matched: [], missing: ['React'], createdAt: '2026-08-25', rejectReason: 'Tajriba yetarli emas' },
];

export const interviews = [
  { id: 'i1', applicationId: 'a1', at: '2026-12-02T11:00', format: 'Ofis', participants: ['e1', 'e3'], result: null, rating: null },
  { id: 'i2', applicationId: 'a6', at: '2026-12-02T15:30', format: 'Online', participants: ['e1', 'e2'], result: null, rating: null },
  { id: 'i3', applicationId: 'a4', at: '2026-11-25T14:00', format: 'Ofis', participants: ['e1', 'e3'], result: 'Arxitektura bo\'yicha kuchli, Go\'ni tez o\'rganadi', rating: 4 },
];

export const inboundMessages = [
  { id: 'm1', channel: 'telegram', sender: '@unknown_user77', text: 'Assalomu alaykum, ish bormi? [rasm.jpg]', receivedAt: '2026-12-02 09:14', status: 'failed', error: 'Rasm sifati past, OCR matnni ajrata olmadi' },
  { id: 'm2', channel: 'hh', sender: 'hh.uz otklik #88231', text: 'Rezyume: Sotuv menejeri... [fayl buzilgan]', receivedAt: '2026-12-02 08:40', status: 'failed', error: 'PDF fayl ochilmadi' },
  { id: 'm3', channel: 'email', sender: 'promo@courses.uz', text: 'Yangi kurslarimizga chegirma! 30% ...', receivedAt: '2026-12-01 18:02', status: 'failed', error: 'Rezyume belgilari topilmadi' },
  { id: 'm4', channel: 'linkedin_forward', sender: 'jobs@datagaze.uz', text: 'Fwd: LinkedIn application — Backend Engineer', receivedAt: '2026-12-01 16:45', status: 'failed', error: 'Vakansiya aniqlanmadi, 3 ta taklif bor' },
  { id: 'm5', channel: 'telegram', sender: '@bobur_net', text: 'Tex support vakansiyasiga rezyume [Bobur.pdf]', receivedAt: '2026-12-02 10:02', status: 'parsed' },
];

export const events = [
  { id: 'ev1', employeeId: 'e3', type: 'vacation', start: '2026-11-25', end: '2026-12-08', days: 14, status: 'active', purpose: 'Yillik ta\'til', orderId: 'o2' },
  { id: 'ev2', employeeId: 'e7', type: 'trip', start: '2026-12-08', end: '2026-12-10', days: 3, place: 'Samarqand', purpose: 'Mijoz (Samarqand viloyat hokimligi) uchun test o\'rnatish', cost: 3200000, status: 'submitted' },
  { id: 'ev3', employeeId: 'e4', type: 'training', start: '2026-12-15', end: '2026-12-17', days: 3, place: 'IT Park, Toshkent', purpose: 'Kubernetes Administrator kursi', organizer: 'IT Park Academy', cost: 4500000, status: 'approved_l1' },
  { id: 'ev4', employeeId: 'e12', type: 'sick', start: '2026-11-30', end: '2026-12-03', days: 4, status: 'active', purpose: 'Shamollash' },
  { id: 'ev5', employeeId: 'e8', type: 'day_off', start: '2026-12-05', end: '2026-12-05', days: 1, purpose: 'Oilaviy sabab', status: 'submitted' },
  { id: 'ev6', employeeId: 'e6', type: 'trip', start: '2026-11-18', end: '2026-11-21', days: 4, place: 'Nukus', purpose: 'Qoraqalpog\'iston bankida mahsulot o\'rnatish', cost: 5600000, status: 'report_due', orderId: 'o4' },
  { id: 'ev7', employeeId: 'e11', type: 'training', start: '2026-11-10', end: '2026-11-12', days: 3, place: 'Online', purpose: 'Performance marketing kursi', cost: 2000000, status: 'closed', orderId: 'o5' },
  { id: 'ev8', employeeId: 'e9', type: 'vacation', start: '2026-12-20', end: '2026-12-30', days: 11, purpose: 'Yillik ta\'til', status: 'order_pending', orderId: 'o3' },
  { id: 'ev9', employeeId: 'e2', type: 'trip', start: '2026-12-01', end: '2026-12-04', days: 4, place: 'Moskva, Rossiya', purpose: 'Hamkor bilan muzokaralar', cost: 18000000, status: 'active', orderId: 'o6' },
  { id: 'ev10', employeeId: 'e5', type: 'day_off', start: '2026-11-28', end: '2026-11-28', days: 1, purpose: 'Shaxsiy', status: 'rejected', rejectReason: 'Sprint yakuni, reliz kuni' },
];

export const orders = [
  { id: 'o1', number: 'K-2026/014', type: 'hire', employeeId: 'e5', date: '2026-10-01', status: 'signed', signedBy: 'e1' },
  { id: 'o2', number: 'T-2026/007', type: 'vacation', employeeId: 'e3', date: '2026-11-20', status: 'signed', signedBy: 'e1', eventId: 'ev1' },
  { id: 'o3', number: 'T-2026/008', type: 'vacation', employeeId: 'e9', date: '2026-12-02', status: 'draft', eventId: 'ev8' },
  { id: 'o4', number: 'S-2026/011', type: 'trip', employeeId: 'e6', date: '2026-11-15', status: 'signed', signedBy: 'e1', eventId: 'ev6' },
  { id: 'o5', number: 'TR-2026/004', type: 'training', employeeId: 'e11', date: '2026-11-05', status: 'signed', signedBy: 'e1', eventId: 'ev7' },
  { id: 'o6', number: 'S-2026/012', type: 'trip', employeeId: 'e2', date: '2026-11-28', status: 'signed', signedBy: 'e1', eventId: 'ev9' },
  { id: 'o7', number: 'K-2026/015', type: 'dismiss', employeeId: 'e13', date: '2026-11-29', status: 'reviewed' },
  { id: 'o8', number: 'K-2026/016', type: 'salary', employeeId: 'e7', date: '2026-12-01', status: 'draft' },
  { id: 'o9', number: 'S-2026/009', type: 'trip', employeeId: 'e8', date: '2026-10-10', status: 'cancelled', replacedBy: 'S-2026/010' },
];

export const reports = [
  { id: 'r1', eventId: 'ev6', employeeId: 'e6', due: '2026-11-24', submittedAt: null, status: 'due', text: null, files: [] },
  { id: 'r2', eventId: 'ev7', employeeId: 'e11', due: '2026-11-17', submittedAt: '2026-11-15', status: 'accepted', text: 'Kurs davomida Google Ads va Meta Ads bo\'yicha kampaniya tuzilishi, A/B testlar o\'rganildi...', files: ['sertifikat.pdf'], aiSummary: 'Performance marketing kursi yakunlandi. Sertifikat ilova qilingan. Kompaniya uchun 3 ta taklif berilgan: retargeting, lead-forma, budjet taqsimoti.' },
  { id: 'r3', eventId: 'ev9', employeeId: 'e2', due: '2026-12-07', submittedAt: null, status: 'due', text: null, files: [] },
  { id: 'r4', eventId: 'ev-old', employeeId: 'e7', due: '2026-11-28', submittedAt: '2026-11-27', status: 'submitted', text: 'Andijon viloyatidagi 2 ta mijozga demo o\'tkazildi. Birinchisi pilotga rozi bo\'ldi...', files: ['chipta.pdf', 'mehmonxona_chek.jpg'], aiSummary: 'Andijondagi 2 ta mijozga demo o\'tkazildi, 1 tasi pilotga rozi. Chiptalar va mehmonxona cheki ilova qilingan. Taksi cheki yetishmaydi (xarajatda ko\'rsatilgan).', place: 'Andijon', typeName: 'Xizmat safari' },
];

export const checklists = [
  {
    id: 'cl1', employeeId: 'e5', kind: 'onboarding', status: 'in_progress', items: [
      { title: 'Ish joyi va kompyuter tayyorlash', owner: 'Texnik yordam', due: '2026-10-01', done: true },
      { title: 'Korporativ email va Employee akkaunt', owner: 'Admin', due: '2026-10-01', done: true },
      { title: 'ClickUp akkaunt ochish', owner: 'Admin', due: '2026-10-02', done: true },
      { title: 'Xavfsizlik bo\'yicha yo\'riqnoma', owner: 'HR mas\'ul', due: '2026-10-03', done: true },
      { title: 'Mentor bilan tanishuv (Sardor T.)', owner: "Bo'lim boshlig'i", due: '2026-10-03', done: true },
      { title: '30 kunlik reja va maqsadlar', owner: "Bo'lim boshlig'i", due: '2026-10-08', done: false },
      { title: 'Sinov muddati oraliq suhbati', owner: 'Rahbar', due: '2026-11-15', done: false },
    ],
  },
  {
    id: 'cl2', employeeId: 'e13', kind: 'offboarding', status: 'in_progress', lastDay: '2026-11-29', reason: 'O\'z xohishi bilan (boshqa shaharga ko\'chish)', items: [
      { title: 'Ariza fayli yuklash', owner: 'HR mas\'ul', due: '2026-11-15', done: true },
      { title: 'Ishlarni topshirish (QA test-case\'lar)', owner: "Bo'lim boshlig'i", due: '2026-11-27', done: true },
      { title: 'Noutbuk va propuskni qaytarish', owner: 'Texnik yordam', due: '2026-11-29', done: false },
      { title: 'Email, ClickUp, VPN akkauntlarini yopish', owner: 'Admin', due: '2026-11-29', done: false },
      { title: 'Yakuniy hisob-kitob (Finance)', owner: 'Finance', due: '2026-12-02', done: false },
    ],
  },
  {
    id: 'cl3', employeeId: 'e12', kind: 'onboarding', status: 'done', items: [
      { title: 'Ish joyi va kompyuter tayyorlash', owner: 'Texnik yordam', due: '2025-03-03', done: true },
      { title: 'Korporativ email', owner: 'Admin', due: '2025-03-03', done: true },
    ],
  },
];

export const timesheetMonths = [
  { month: '2026-11', status: 'draft' },
  { month: '2026-10', status: 'confirmed' },
  { month: '2026-09', status: 'confirmed' },
];

// Sales rahbari — faqat Sotuv bo'limi boshlig'i (sales-zanjir spec Q5): umumiy "Bo'lim boshlig'i" roli Sales'siz,
// "Sotuv bo'limi boshlig'i" — o'sha HR ruxsatlari va Sales rahbari darajasi
export function salesRoles<T extends { label: string; description: string; sales?: string | null }>(roles: Record<string, T>): Record<string, T> {
  const head = roles.head;
  return {
    ...roles,
    head: { ...head, sales: null },
    sales_head: { ...head, label: "Sotuv bo'limi boshlig'i", description: "O'z bo'limi: 1-tasdiq, vakansiya so'rovi; Sales: barcha bitimlarni ko'radi, mas'ulni almashtiradi", sales: 'manager' },
  };
}

// Xodimlarga biriktirilgan rollar. Biriktirilmaganlar — rolsiz (tizimga kirmaydi).
export const employeeRoles: Record<string, string> = {
  e1: 'ceo',
  e2: 'sales_head', e3: 'head', e6: 'head', e11: 'head',
  e10: 'hr',
  e9: 'finance',
  e7: 'sales', e8: 'sales',
};

// Noyabr davomati (kelish/ketish vaqtlari hisoblab chiqariladi). Dam olish kunlari kirmaydi; hodisa bilan qoplangan kun — vaqtsiz
export function attendanceFor(employeeId: string): { date: string; in: string | null; out: string | null; absent: boolean }[] {
  const covering = events.filter((e) => e.employeeId === employeeId && ['active', 'closed', 'report_due'].includes(e.status));
  const num = Number(employeeId.slice(1));
  const hhmm = (h: string, m: number) => `${h}:${String(m).padStart(2, '0')}`;
  return Array.from({ length: 30 }, (_, i) => i + 1)
    .map((d) => ({ d, date: `2026-11-${String(d).padStart(2, '0')}` }))
    .filter(({ date }) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()))
    .map(({ d, date }) => {
      const absent = employeeId === 'e5' && d === 28;
      if (absent || covering.some((e) => date >= e.start && date <= e.end)) return { date, in: null, out: null, absent };
      const n = (d * 7 + employeeId.length * 13 + num * 3) % 17;
      const late = employeeId === 'e7' ? (d % 3 === 0 ? 18 + (d % 10) : 0) : n === 3 ? 12 : 0;
      return { date, in: hhmm('09', late + (n % 5)), out: hhmm('18', ((n * 3) % 50) + 5), absent };
    });
}
