import type { DealStage } from '../generated/prisma/enums.js';

// TZ 3-bo'lim — frontend ../datagaze-business/src/pages/sales/constants/sales.constants.ts bilan bir xil
export const STAGE_ORDER: DealStage[] = ['lead', 'contact', 'presentation', 'pilot', 'purchase', 'tender', 'contract', 'active', 'renewal'];
export const OPEN_STAGES: DealStage[] = ['lead', 'contact', 'presentation', 'pilot', 'purchase', 'tender', 'contract'];
export const AUTO_STAGES: DealStage[] = ['active', 'renewal'];

export const NEXT: Record<DealStage, DealStage[]> = {
  lead: ['contact'],
  contact: ['presentation'],
  presentation: ['pilot', 'purchase'],
  pilot: ['purchase'],
  purchase: ['tender', 'contract'],
  tender: ['contract'],
  contract: [],
  active: [],
  renewal: [],
  lost: [],
};

export const STAGE_LABEL: Record<DealStage, string> = {
  lead: 'Lid',
  contact: 'Aloqa',
  presentation: 'Prezentatsiya',
  pilot: 'Test pilot',
  purchase: "Xarid yo'li",
  tender: 'Tender',
  contract: 'Shartnoma',
  active: 'Faol mijoz',
  renewal: 'Yangilanish',
  lost: 'Rad etildi',
};

export const ACTIVITY_LABEL = { call: "Qo'ng'iroq", letter: 'Xat', meeting: 'Uchrashuv', note: 'Izoh' } as const;

// To'lov rejasi: avans 30% (imzodan +10 kun), qoldiq 70% (+60 kun)
export const ADVANCE_PERCENT = 30;
export const ADVANCE_DAYS = 10;
export const BALANCE_DAYS = 60;

export const som = (n: bigint | number) => `${Number(n).toLocaleString('ru-RU')} so'm`;

// Tashkilot sohasi va hududi — frontend sales.constants.ts dagi `industries` va `regions` bilan bir xil (Excel shabloni va importi)
export const INDUSTRIES = ['Bank', 'Moliya', 'Davlat', 'Telekom', 'Sanoat', 'Energetika', "Sog'liqni saqlash", "Ta'lim", 'Chakana savdo', 'Logistika', 'Agrosanoat'];
export const REGIONS = ['Toshkent sh.', 'Toshkent vil.', 'Samarqand', 'Buxoro', "Farg'ona", 'Andijon', 'Namangan', 'Navoiy', 'Qashqadaryo', 'Xorazm', 'Jizzax', 'Sirdaryo', 'Surxondaryo', "Qoraqalpog'iston"];

// Mijoz holati va muhimligi — nomlari frontend organization.constants.ts bilan bir xil (Excel eksport va import)
export const CLIENT_STATUS_LABELS = {
  new: 'Yangi',
  call: "Qo'ng'iroq",
  contacted: "Bog'lanilgan",
  meeting: 'Uchrashuv',
  offer: 'Tijorat taklifi',
  demo: "Demo o'rnatilgan",
  signed: 'Shartnoma imzolangan',
  support: 'Texnik yordamda',
} as const;
export const SOLD_CLIENT_STATUSES = ['signed', 'support'] as const satisfies (keyof typeof CLIENT_STATUS_LABELS)[];
export const PRIORITY_LABELS = { urgent: 'Shoshilinch', high: 'Yuqori', normal: "O'rta", low: 'Past' } as const;
