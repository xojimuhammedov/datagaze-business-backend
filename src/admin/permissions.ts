// Ruxsatlar katalogi — frontend ../datagaze-business/src/shared/mock/roles.ts (HR_PAGES, HR_ACTIONS, SALES_LEVELS) nusxasi.
// Backend rootDir = src, shuning uchun frontend faylini import qila olmaydi — o'zgartirsangiz ikkalasini ham yangilang.
import { z } from 'zod';

export const HR_PAGES = [
  { key: 'today', label: 'Bugungi ishlar' },
  { key: 'dashboard', label: 'Rahbar paneli' },
  { key: 'vacancies', label: 'Vakansiyalar' },
  { key: 'candidates', label: 'Nomzodlar' },
  { key: 'inbox', label: 'Kiruvchi xabarlar' },
  { key: 'reserve', label: 'Rezerv bazasi' },
  { key: 'employees', label: 'Xodimlar' },
  { key: 'checklists', label: 'Onboarding / ketish' },
  { key: 'events', label: 'Hodisalar' },
  { key: 'orders', label: 'Buyruqlar' },
  { key: 'reports', label: 'Hisobotlar' },
  { key: 'attendance', label: 'Davomat' },
  { key: 'timesheet', label: 'Tabel' },
  { key: 'admin', label: 'Admin sozlamalari' },
] as const;

type Action = { key: string; label: string; group: string; options?: readonly { value: string; label: string }[] };

export const HR_ACTIONS: readonly Action[] = [
  { key: 'requestVacancy', label: "Vakansiya so'rash", group: 'Rekrutment' },
  { key: 'manageVacancy', label: 'Vakansiyani tasdiqlash / boshqarish', group: 'Rekrutment' },
  { key: 'candidate', label: 'Nomzod bilan ishlash', group: 'Rekrutment', options: [{ value: 'propose', label: 'Taklif berish' }, { value: 'full', label: "To'liq" }] },
  { key: 'addEmployee', label: "Xodim qo'shish", group: 'Xodimlar' },
  { key: 'approveL1', label: "1-bosqich tasdig'i", group: 'Hodisalar', options: [{ value: 'dept', label: "O'z bo'limi" }, { value: 'sick', label: 'Faqat kasallik' }, { value: 'all', label: 'Barchasi' }] },
  { key: 'approveL2', label: "2-bosqich tasdig'i", group: 'Hodisalar' },
  { key: 'ownEventsOnly', label: "Faqat o'z hodisalari", group: 'Hodisalar' },
  { key: 'signOrder', label: 'Buyruqni imzolash', group: 'Buyruqlar' },
  { key: 'editOrder', label: 'Buyruqni tahrirlash / tekshirish', group: 'Buyruqlar' },
  { key: 'reviewReport', label: "Hisobotni ko'rib chiqish", group: 'Nazorat' },
  { key: 'closeFlag', label: 'Signalni yopish', group: 'Nazorat' },
  { key: 'timesheet', label: 'Tabel', group: 'Nazorat', options: [{ value: 'prepare', label: 'Tayyorlash' }, { value: 'approve', label: 'Tasdiqlash' }, { value: 'accept', label: 'Qabul qilish (Finance)' }, { value: 'all', label: "To'liq" }] },
  { key: 'admin', label: 'Admin sozlamalari', group: 'Tizim', options: [{ value: 'templates', label: 'Faqat shablonlar' }, { value: 'all', label: "To'liq" }] },
];

export const SCOPES = [
  { value: 'all', label: 'Butun kompaniya' },
  { value: 'dept', label: "Faqat o'z bo'limi" },
] as const;

export const SALARY_ACCESS = [
  { value: null, label: "Ko'rinmaydi" },
  { value: 'view', label: "Ko'rish" },
  { value: 'edit', label: "Ko'rish va o'zgartirish" },
] as const;

export const SALES_LEVELS = [
  { value: 'rep', label: 'Sales xodimi' },
  { value: 'manager', label: 'Sales rahbari' },
  { value: 'finance', label: 'Finance' },
  { value: 'admin', label: 'Admin' },
] as const;

export type RoleCan = Record<string, string | boolean | null>;

// Yangi rol uchun boshlang'ich "can": tanlovli amallar null, boolean amallar false
export const EMPTY_CAN: RoleCan = Object.fromEntries(HR_ACTIONS.map((a) => [a.key, a.options ? null : false]));

const PAGE_KEYS = HR_PAGES.map((p) => p.key) as [string, ...string[]];

// "can" — faqat katalogdagi kalitlar va qiymatlar (xato yozilgan kalit → 400)
export const roleCanSchema = z.strictObject(
  Object.fromEntries(
    HR_ACTIONS.map((a) => [
      a.key,
      (a.options ? z.enum(a.options.map((o) => o.value) as [string, ...string[]]).nullable() : z.boolean()).optional(),
    ]),
  ) as Record<string, z.ZodOptional<z.ZodType<string | boolean | null>>>,
);

export const rolePagesSchema = z
  .array(z.enum(PAGE_KEYS))
  .transform((xs) => PAGE_KEYS.filter((k) => xs.includes(k)));

export const catalog = () => ({
  pages: HR_PAGES,
  actions: HR_ACTIONS,
  scopes: SCOPES,
  salary: SALARY_ACCESS,
  salesLevels: SALES_LEVELS,
  emptyCan: EMPTY_CAN,
});
